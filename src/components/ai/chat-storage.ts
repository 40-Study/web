/**
 * Lưu phiên chat AI trên trình duyệt theo từng người dùng: `session_id` (để AI nhớ ngữ cảnh) + tối đa
 * MAX_STORED tin gần nhất (để tải lại trang không mất cuộc trò chuyện). Backend không có API đọc lịch sử chat.
 */

import { parseAiChatActions, type AiChatAction, type AiChatPage } from "@/services/ai.service";
import { finalizeThinkingSteps, type ChatThinkingStep } from "./chat-thinking";
import type { AiAttachmentItem } from "./global/ai-attachments";

/**
 * pending: chờ người dùng quyết định; sending: đã bấm xác nhận, yêu cầu gửi đang (hoặc đã từng) chạy; sent: đã gửi
 * xong; dismissed: người dùng huỷ. "sending" được ghi xuống bộ nhớ TRƯỚC khi gọi API: tải lại trang, đóng ngăn hay
 * mở tab khác giữa chừng đều thấy trạng thái này và không cho gửi lần hai.
 */
export type ChatActionStatus = "pending" | "sending" | "sent" | "dismissed";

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
  /** Tin của người dùng: trang đang xem và các mục đính kèm lúc hỏi (hiện chip, và dùng lại khi "Thử lại"). */
  page?: AiChatPage;
  attachments?: AiAttachmentItem[];
  /** Tin của AI: thẻ hành động đề xuất và trạng thái từng thẻ (cùng thứ tự) để tải lại trang không gửi trùng. */
  actions?: AiChatAction[];
  actionStatuses?: ChatActionStatus[];
}

export interface StoredChat {
  sessionId: string;
  messages: ChatMessage[];
}

export const MAX_STORED = 50;

export const CHAT_STORAGE_PREFIX = "fortex:ai-chat:";

export const chatStorageKey = (userId: string) => `${CHAT_STORAGE_PREFIX}${userId || "anon"}`;

/**
 * Xoá mọi cuộc trò chuyện AI trong trình duyệt (mọi người dùng). Gọi khi đăng xuất hoặc mất phiên: nội dung chat có
 * thể chứa điểm số, lịch học của con... nên không được nằm lại cho người dùng sau trên cùng máy.
 */
export function clearAllAiChats(): void {
  try {
    const storage = window.localStorage;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k?.startsWith(CHAT_STORAGE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => storage.removeItem(k));
  } catch {
    /* không đụng được storage: đăng xuất vẫn phải thành công */
  }
}

export function newSessionId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isMessage(value: unknown): value is ChatMessage {
  const m = value as ChatMessage;
  return !!m && typeof m.id === "string" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string";
}

/** Thẻ hành động đọc lại từ localStorage cũng phải qua bộ lọc (đường dẫn nội bộ, loại hợp lệ) như lúc nhận từ mạng. */
function sanitizeActions(m: ChatMessage): ChatMessage {
  if (m.actions === undefined) return m;
  const actions = parseAiChatActions(m.actions);
  const intact = Array.isArray(m.actions) && actions.length === m.actions.length;
  return {
    ...m,
    actions: actions.length > 0 ? actions : undefined,
    // Có thẻ bị loại thì thứ tự lệch: bỏ trạng thái đã lưu để không gán nhầm "đã gửi" sang thẻ khác.
    actionStatuses: intact && Array.isArray(m.actionStatuses) ? m.actionStatuses : undefined,
  };
}

export function readChat(key: string): StoredChat {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredChat>;
      if (typeof parsed.sessionId === "string" && parsed.sessionId && Array.isArray(parsed.messages)) {
        // Tin đang stream khi tab đóng thì không bao giờ xong: coi như đã dừng.
        const messages = parsed.messages.filter(isMessage).map(sanitizeActions).map((m) =>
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
