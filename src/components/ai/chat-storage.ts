/**
 * Lưu phiên chat AI trên trình duyệt theo từng người dùng: `session_id` (để AI nhớ ngữ cảnh) + tối đa
 * MAX_STORED tin gần nhất (để tải lại trang không mất cuộc trò chuyện). Backend không có API đọc lịch sử chat.
 */

import { finalizeThinkingSteps, type ChatThinkingStep } from "./chat-thinking";

export type ChatRole = "user" | "assistant";
/** streaming: đang nhận chữ; stopped: người dùng bấm dừng; unavailable: AI 503; error: lỗi khác. */
export type ChatMessageStatus = "streaming" | "done" | "stopped" | "unavailable" | "error";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  status: ChatMessageStatus;
  /** Câu lỗi tiếng Việt khi status là "error". */
  error?: string;
  /** Tiến trình suy nghĩ kiểu AIZ (stream từ AI harness), lưu cùng tin nhắn để mở xem lại sau khi tải lại trang. */
  thinkingSteps?: ChatThinkingStep[];
  thinkingStartedAt?: number;
  thinkingDurationMs?: number;
}

export interface StoredChat {
  sessionId: string;
  messages: ChatMessage[];
}

export const MAX_STORED = 50;

export const chatStorageKey = (userId: string) => `fortex:ai-chat:${userId || "anon"}`;

export function newSessionId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isMessage(value: unknown): value is ChatMessage {
  const m = value as ChatMessage;
  return !!m && typeof m.id === "string" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string";
}

export function readChat(key: string): StoredChat {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredChat>;
      if (typeof parsed.sessionId === "string" && parsed.sessionId && Array.isArray(parsed.messages)) {
        // Tin đang stream khi tab đóng thì không bao giờ xong: coi như đã dừng.
        const messages = parsed.messages.filter(isMessage).map((m) =>
          m.status === "streaming"
            ? {
                ...m,
                status: "stopped" as const,
                ...(m.thinkingSteps?.length
                  ? { thinkingSteps: finalizeThinkingSteps(m.thinkingSteps, "stopped") }
                  : {}),
              }
            : m
        );
        return { sessionId: parsed.sessionId, messages };
      }
    }
  } catch {
    /* localStorage bị chặn hoặc dữ liệu hỏng: bắt đầu phiên mới */
  }
  return { sessionId: newSessionId(), messages: [] };
}

export function writeChat(key: string, chat: StoredChat): void {
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ sessionId: chat.sessionId, messages: chat.messages.slice(-MAX_STORED) })
    );
  } catch {
    /* hết quota / chế độ riêng tư: chat vẫn chạy, chỉ không giữ được khi tải lại */
  }
}
