/** id phần tử DOM của một tin trong khung chat: đích cuộn của "xem tin được trả lời" và kết quả tìm tin. */
export function messageDomId(messageId: string): string {
  return `message-${messageId}`;
}

/**
 * Cuộn tới tin đã nạp trong khung chat và nháy nền ngắn để dễ thấy.
 * Trả về false khi tin chưa nạp (cũ hơn trang đang tải): nơi gọi báo cho người dùng.
 */
export function scrollToMessage(messageId: string): boolean {
  const el = document.getElementById(messageDomId(messageId));
  if (!el) return false;
  el.scrollIntoView?.({ behavior: "smooth", block: "center" });
  el.classList.add("bg-accent");
  window.setTimeout(() => el.classList.remove("bg-accent"), 1500);
  return true;
}
