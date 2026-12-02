import { HttpError, serverApi } from "@/lib/server-api";
import type { RoomUnavailableInput } from "./room-unavailable-reason";

/**
 * Trạng thái + giờ bắt đầu của buổi để chọn thông điệp "chưa vào được" (chỉ gọi khi join thất bại, nên không làm chậm lần
 * vào thành công). Dùng cookie của chính người xem, không cache. Lỗi HTTP chỉ ghi lại mã (401/404...), lỗi khác coi như không biết.
 */
export async function readSessionBrief(sessionId: string): Promise<RoomUnavailableInput> {
  try {
    const session = await serverApi.get<{ status?: string; scheduled_at?: string }>(`/livestream/${encodeURIComponent(sessionId)}`);
    return { session };
  } catch (err) {
    return err instanceof HttpError ? { fetchStatus: err.status } : {};
  }
}
