/**
 * Trợ lý AI cho học viên (G1, contract C2 ngày 29/11/2026).
 *
 * Trước đây route này redirect về /home theo quyết định tạm bỏ AI (09/2026). Chính sách hiện hành là AI GIỮ NGUYÊN:
 * khôi phục trang chat; khi service AI không chạy, backend trả 503 `ai_unavailable` và trang hiện "Trợ lý AI tạm
 * không khả dụng" kèm nút thử lại chứ không ẩn mục.
 */
import { AiChatPanel } from "@/components/ai/ai-chat-panel";

export default function AiChatPage() {
  return <AiChatPanel />;
}
