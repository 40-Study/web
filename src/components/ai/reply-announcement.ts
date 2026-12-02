import type { ChatMessage } from "./chat-storage";

/**
 * Nội dung của vùng thông báo cho trình đọc màn hình (role="status"). Chỉ có chữ khi một câu trả lời đã kết thúc,
 * không báo từng đoạn stream: danh sách hội thoại đặt aria-busy khi đang trả lời, nên không cần aria-live trên list.
 */
export function replyAnnouncement(messages: ChatMessage[], isSending: boolean): string {
  if (isSending) return "";
  const last = [...messages].reverse().find((m) => m.role === "assistant");
  if (!last) return "";
  if (last.status === "done") return "Trợ lý AI đã trả lời.";
  if (last.status === "error" || last.status === "unavailable") return "Trợ lý AI chưa trả lời được.";
  return "";
}
