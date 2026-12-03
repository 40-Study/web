import type { AiChatTurn } from "@/services/ai.service";
import type { ChatMessage } from "./chat-storage";

/** Số tin gần nhất gửi kèm mỗi câu hỏi (backend giữ tối đa 20, mỗi tin ≤ 4000 ký tự). */
export const HISTORY_MAX_MESSAGES = 16;
const HISTORY_MAX_CHARS = 4000;

/**
 * Lịch sử gửi kèm câu hỏi của `replyId`: các tin đã hoàn tất đứng TRƯỚC tin trả lời đó, trừ chính câu hỏi (gửi riêng ở `message`).
 * AI chỉ dùng khi phía harness mất lịch sử của phiên (khởi động lại, luồng do đường dự phòng trả lời); phiên còn lịch sử thì bỏ qua.
 * Tin đang chạy, bị lỗi hoặc đã dừng giữa chừng không đưa vào vì không phải lượt trọn vẹn.
 */
export function buildChatHistory(messages: ChatMessage[], replyId: string): AiChatTurn[] {
  const index = messages.findIndex((m) => m.id === replyId);
  const before = index < 0 ? messages : messages.slice(0, index);
  const question = before.length > 0 && before[before.length - 1].role === "user" ? before.length - 1 : before.length;
  return before
    .slice(0, question)
    .filter((m) => m.status === "done" && m.content.trim() !== "")
    .slice(-HISTORY_MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, HISTORY_MAX_CHARS) }));
}
