/**
 * Bộ tách event SSE cho `POST /api/ai/chat/stream` (contract C2).
 *
 * Mỗi event là `data: {"chunk": string, "is_final": bool}` (event cuối có thể kèm `actions`) hoặc `data: {"error": "ai_unavailable"}`, cách nhau bằng
 * một dòng trống. Mạng có thể cắt bytes ở BẤT KỲ đâu (giữa dòng, giữa ký tự UTF-8 nhiều byte), nên parser giữ phần
 * dư chưa trọn event trong `buffer` và chỉ phát event khi đã gặp dòng trống. TextDecoder dùng `stream: true` để ký
 * tự tiếng Việt bị cắt đôi giữa hai chunk không thành ký tự lỗi.
 */

import { parseAiChatActions, type AiChatAction } from "@/services/ai.service";
import type { ChatThinkingEvent } from "./chat-thinking";

/** `sessionId`: contract C2 (cập nhật 29/11) — event cuối mang `session_id` backend đã dùng. */
export type ChatStreamEvent =
  | { kind: "chunk"; chunk: string; isFinal: boolean; sessionId?: string; actions?: AiChatAction[] }
  | { kind: "thinking"; thinking: ChatThinkingEvent; sessionId?: string }
  | { kind: "error"; error: string };

interface RawEvent {
  chunk?: unknown;
  is_final?: unknown;
  error?: unknown;
  session_id?: unknown;
  thinking?: unknown;
  actions?: unknown;
}

function isThinkingPayload(value: unknown): value is ChatThinkingEvent {
  if (!value || typeof value !== "object") return false;
  const t = value as Partial<ChatThinkingEvent>;
  return typeof t.id === "string" && typeof t.title === "string";
}

function toEvent(data: string): ChatStreamEvent | null {
  let raw: RawEvent;
  try {
    raw = JSON.parse(data) as RawEvent;
  } catch {
    // Dòng data không phải JSON (keep-alive, rác): bỏ qua thay vì làm hỏng cả luồng.
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.error === "string" && raw.error) return { kind: "error", error: raw.error };
  const sessionPart = typeof raw.session_id === "string" && raw.session_id ? { sessionId: raw.session_id } : {};
  if (isThinkingPayload(raw.thinking)) {
    return { kind: "thinking", thinking: raw.thinking, ...sessionPart };
  }
  // Thẻ hành động chỉ đi kèm sự kiện cuối (sau khi câu trả lời đã qua gate ở backend).
  const actions = raw.is_final === true ? parseAiChatActions(raw.actions) : [];
  return {
    kind: "chunk",
    chunk: typeof raw.chunk === "string" ? raw.chunk : "",
    isFinal: raw.is_final === true,
    ...sessionPart,
    ...(actions.length > 0 ? { actions } : {}),
  };
}

/** Gom các dòng `data:` của một block event (SSE cho phép một event nhiều dòng data, nối bằng "\n"). */
function parseBlock(block: string): ChatStreamEvent | null {
  const dataLines: string[] = [];
  for (const line of block.split("\n")) {
    if (!line.startsWith("data:")) continue; // bỏ "event:", "id:", comment ":"
    dataLines.push(line.slice(5).replace(/^ /, ""));
  }
  if (dataLines.length === 0) return null;
  return toEvent(dataLines.join("\n"));
}

export class SseParser {
  private buffer = "";
  private readonly decoder = new TextDecoder();

  /** Nạp bytes mới, trả các event đã trọn vẹn. */
  push(bytes: Uint8Array): ChatStreamEvent[] {
    this.buffer += this.decoder.decode(bytes, { stream: true });
    return this.drain(false);
  }

  /** Luồng đóng: xả phần còn lại (event cuối có thể thiếu dòng trống kết thúc). */
  end(): ChatStreamEvent[] {
    this.buffer += this.decoder.decode();
    return this.drain(true);
  }

  private drain(flush: boolean): ChatStreamEvent[] {
    // Chuẩn hoá CRLF về LF để tách block bằng một dấu duy nhất. Chuẩn hoá trên CẢ buffer mỗi lần (không riêng
    // chunk mới) để "\r" cuối chunk trước + "\n" đầu chunk sau vẫn ghép thành một xuống dòng.
    this.buffer = this.buffer.replace(/\r\n/g, "\n");
    const blocks = this.buffer.split("\n\n");
    this.buffer = flush ? "" : (blocks.pop() ?? "");
    const events: ChatStreamEvent[] = [];
    for (const block of blocks) {
      const event = parseBlock(block);
      if (event) events.push(event);
    }
    return events;
  }
}
