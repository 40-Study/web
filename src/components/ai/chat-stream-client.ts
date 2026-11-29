/**
 * Gọi `POST /api/ai/chat/stream` (SSE) bằng fetch + ReadableStream: EventSource chỉ hỗ trợ GET nên không dùng được.
 * Xác thực bằng cookie httpOnly (như axios `withCredentials`), nên chỉ cần `credentials: "include"`; 401 thì làm
 * mới phiên một lần qua cùng `refreshSession()` của api-client rồi gọi lại.
 *
 * Luồng SSE không trả `session_id` (contract C2), nên phía web tự cấp id (≤100 ký tự, backend chấp nhận chuỗi bất kỳ)
 * và gửi lại ở mọi lượt sau để AI nhớ ngữ cảnh.
 */
import { refreshSession } from "@/lib/api-client";
import { ApiError, AuthError, NetworkError, RateLimitError } from "@/lib/errors";
import { AiUnavailableError, type AiChatRequest } from "@/services/ai.service";
import { SseParser } from "./sse-parser";

export type StreamOutcome = "completed" | "aborted";

/** Lỗi trước khi có chunk nào: nơi gọi có thể chuyển sang POST /ai/chat thay vì báo lỗi ngay. */
export class StreamNotSupportedError extends Error {
  constructor() {
    super("stream-not-supported");
    this.name = "StreamNotSupportedError";
  }
}

async function post(input: AiChatRequest, signal: AbortSignal): Promise<Response> {
  return fetch("/api/ai/chat/stream", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(input),
    signal,
  });
}

async function readJsonBody(res: Response): Promise<{ code?: string; error?: string; message?: string }> {
  try {
    return (await res.json()) as { code?: string; error?: string; message?: string };
  } catch {
    return {};
  }
}

async function failure(res: Response): Promise<Error> {
  const body = await readJsonBody(res);
  if (res.status === 503) return new AiUnavailableError();
  if (res.status === 401) return new AuthError("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after"));
    return new RateLimitError(Number.isFinite(retry) && retry > 0 ? retry : undefined);
  }
  // 404/405/501: backend chưa có route stream → cho phép rơi về POST /ai/chat.
  if (res.status === 404 || res.status === 405 || res.status === 501) return new StreamNotSupportedError();
  const isClient = res.status >= 400 && res.status < 500;
  return new ApiError(
    res.status,
    body.code ?? "UNKNOWN",
    isClient && body.message ? body.message : "Có lỗi xảy ra, vui lòng thử lại"
  );
}

/**
 * Stream câu trả lời; gọi `onChunk` với từng đoạn chữ. Trả "aborted" khi người dùng bấm dừng.
 * Lỗi giữa chừng (`{"error":"ai_unavailable"}` hoặc đứt mạng) ném AiUnavailableError/NetworkError — phần chữ đã
 * nhận vẫn nằm ở nơi gọi.
 */
export async function streamChat(
  input: AiChatRequest,
  onChunk: (text: string) => void,
  signal: AbortSignal
): Promise<StreamOutcome> {
  const send = async (): Promise<Response | null> => {
    try {
      return await post(input, signal);
    } catch {
      if (signal.aborted) return null;
      throw new NetworkError();
    }
  };
  let res = await send();
  if (res?.status === 401) {
    try {
      await refreshSession();
    } catch {
      throw new AuthError("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
    }
    res = await send();
  }
  if (!res) return "aborted";
  if (!res.ok) throw await failure(res);
  if (!res.body || !(res.headers.get("content-type") ?? "").includes("text/event-stream")) {
    // Proxy/backend trả JSON thay vì SSE: không đọc được luồng, để nơi gọi dùng POST thường.
    throw new StreamNotSupportedError();
  }

  const reader = res.body.getReader();
  const parser = new SseParser();
  const handle = (events: ReturnType<SseParser["push"]>): boolean => {
    for (const event of events) {
      if (event.kind === "error") throw new AiUnavailableError();
      if (event.chunk) onChunk(event.chunk);
      if (event.isFinal) return true;
    }
    return false;
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        handle(parser.end());
        return "completed";
      }
      if (handle(parser.push(value))) {
        await reader.cancel().catch(() => undefined);
        return "completed";
      }
    }
  } catch (error) {
    if (signal.aborted) return "aborted";
    if (error instanceof AiUnavailableError) throw error;
    throw new NetworkError();
  }
}
