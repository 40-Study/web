import { MeetApiError, MeetNetworkError } from '@/lib/meet/api';

/** Chờ giữa các lần gọi chi tiết buổi học: tổng 3 lần (lần đầu, sau 1s, sau thêm 2s). */
export const SESSION_DETAIL_RETRY_DELAYS_MS: readonly number[] = [1000, 2000];

export class RetryAbortedError extends Error {
  constructor() {
    super('retry aborted');
    this.name = 'RetryAbortedError';
  }
}

/**
 * Lỗi đáng thử lại: không tới được server (MeetNetworkError), 5xx, 408, 429. 4xx khác (403 không thuộc phiên, 404 không
 * có buổi) gọi lại vẫn vậy; lỗi khác (parse JSON, lỗi lập trình) cũng không thử lại.
 */
export function isRetryableError(err: unknown): boolean {
  if (err instanceof MeetNetworkError) return true;
  if (err instanceof MeetApiError) {
    return err.status >= 500 || err.status === 408 || err.status === 429;
  }
  return false;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new RetryAbortedError());
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new RetryAbortedError());
    }
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Gọi `fn`, lỗi thì chờ lần lượt theo `delaysMs` rồi gọi lại (tổng cộng `delaysMs.length + 1` lần). Huỷ qua `signal`
 * (rời phòng, đổi buổi) thì dừng ngay và reject `RetryAbortedError` — nơi gọi bỏ qua, không cập nhật state.
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  { delaysMs, signal, shouldRetry = isRetryableError }: { delaysMs: readonly number[]; signal: AbortSignal; shouldRetry?: (err: unknown) => boolean },
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    if (signal.aborted) throw new RetryAbortedError();
    try {
      return await fn();
    } catch (err) {
      if (signal.aborted) throw new RetryAbortedError();
      if (attempt >= delaysMs.length || !shouldRetry(err)) throw err;
      await wait(delaysMs[attempt], signal);
    }
  }
}
