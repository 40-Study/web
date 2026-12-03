/**
 * Gọi `POST /api/ai/chat/stream` (SSE) bằng fetch + ReadableStream: EventSource chỉ hỗ trợ GET nên không dùng được.
 * Xác thực bằng cookie httpOnly (như axios `withCredentials`), nên chỉ cần `credentials: "include"`; 401 thì làm
 * mới phiên một lần qua cùng `refreshSession()` của api-client rồi gọi lại.
 *
 * Phiên đầu web tự cấp `session_id` (≤100 ký tự, backend chấp nhận chuỗi bất kỳ) và gửi lại ở mọi lượt sau để AI nhớ
 * ngữ cảnh. Backend trả lại id thật qua header `X-AI-Session-Id` hoặc event cuối (contract C2 cập nhật 29/11); có thì
 * nơi gọi lưu id đó.
 */
import { refreshSession } from "@/lib/api-client";
import { ApiError, AuthError, NetworkError, RateLimitError } from "@/lib/errors";
import { AiUnavailableError, type AiChatAction, type AiChatRequest } from "@/services/ai.service";
import type { ChatThinkingEvent } from "./chat-thinking";
import { SseParser } from "./sse-parser";

/**
 * `sessionId`: id backend đã dùng, đọc từ header `X-AI-Session-Id` hoặc event cuối (contract C2 cập nhật 29/11,
 * cái nào có; event cuối thắng vì tới sau). Không có thì nơi gọi giữ id mình đã gửi.
 */
export interface StreamResult {
  outcome: "completed" | "aborted";
  sessionId?: string;
  /** Thẻ hành động AI đề xuất, đọc từ sự kiện cuối; vắng khi không có. */
  actions?: AiChatAction[];
}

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
 * Stream câu trả lời; gọi `onChunk` với từng đoạn chữ và `onThinking` (nếu có) cho các bước suy nghĩ realtime.
 * Trả "aborted" khi người dùng bấm dừng.
 * Lỗi giữa chừng (`{"error":"ai_unavailable"}` hoặc đứt mạng) ném AiUnavailableError/NetworkError — phần chữ đã
 * nhận vẫn nằm ở nơi gọi.
 */
export async function streamChat(
  input: AiChatRequest,
  onChunk: (text: string) => void,
  signal: AbortSignal,
  onThinking?: (event: ChatThinkingEvent) => void
): Promise<StreamResult> {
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
  if (!res) return { outcome: "aborted" };
  if (!res.ok) throw await failure(res);
  if (!res.body || !(res.headers.get("content-type") ?? "").includes("text/event-stream")) {
    // Proxy/backend trả JSON thay vì SSE: không đọc được luồng, để nơi gọi dùng POST thường.
    throw new StreamNotSupportedError();
  }

  let sessionId = res.headers.get("x-ai-session-id")?.trim() || undefined;
  let actions: AiChatAction[] | undefined;
  const reader = res.body.getReader();
  const parser = new SseParser();
  const handle = (events: ReturnType<SseParser["push"]>): boolean => {
    for (const event of events) {
      if (event.kind === "error") throw new AiUnavailableError();
      if (event.sessionId) sessionId = event.sessionId;
      if (event.kind === "thinking") {
        onThinking?.(event.thinking);
        continue;
      }
      if (event.chunk) onChunk(event.chunk);
      if (event.actions) actions = event.actions;
      if (event.isFinal) return true;
    }
    return false;
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        handle(parser.end());
        return { outcome: "completed", sessionId, actions };
      }
      if (handle(parser.push(value))) {
        await reader.cancel().catch(() => undefined);
        return { outcome: "completed", sessionId, actions };
      }
    }
  } catch (error) {
    if (signal.aborted) return { outcome: "aborted", sessionId };
    if (error instanceof AiUnavailableError) throw error;
    throw new NetworkError();
  }
}
