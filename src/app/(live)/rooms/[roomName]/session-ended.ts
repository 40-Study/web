import { ApiError } from "@/lib/errors";

/** Topic của gói data backend gửi cho cả phòng ngay trước khi xoá phòng LiveKit lúc buổi học kết thúc. */
export const SESSION_ENDED_TOPIC = "session_ended";

/** Mã 409 của POST /livestream/:id/end khi buổi đã kết thúc/huỷ từ trước (khác ERR_LIVE_NOT_STARTED: chưa kết thúc được). */
export const LIVE_ALREADY_ENDED_CODE = "ERR_LIVE_ALREADY_ENDED";

/** Kết thúc buổi trả 409 "đã kết thúc rồi": mục tiêu đã đạt nên coi là thành công. Mọi 409 khác là lỗi thật. */
export function isAlreadyEndedError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409 && err.code === LIVE_ALREADY_ENDED_CODE;
}

/**
 * Gói `session_ended` hợp lệ: chỉ nhận gói do máy chủ gửi (LiveKit không gắn người gửi), không nhận gói một người trong
 * phòng tự phát cùng topic để đẩy người khác ra.
 */
export function isSessionEndedPacket(payload: Uint8Array, topic: string | undefined, senderIdentity: string | undefined): boolean {
  if (topic !== SESSION_ENDED_TOPIC || senderIdentity) return false;
  try {
    const data = JSON.parse(new TextDecoder().decode(payload));
    return data?.type === SESSION_ENDED_TOPIC;
  } catch {
    return false;
  }
}
