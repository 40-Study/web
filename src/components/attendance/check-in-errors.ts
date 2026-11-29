import { ApiError } from "@/lib/errors";

/**
 * Câu tiếng Việt cho lỗi tự check-in/check-out (POST /sessions/:sessionId/check-in|check-out). Backend trả câu tiếng
 * Anh trong `error` (schedule_service.go), nên dịch theo status/mã, không hiện thẳng.
 * - 409: ngoài ngày của buổi (giờ VN) hoặc buổi đã huỷ/kết thúc.
 * - 422 ERR_SESSION_NOT_STARTED: buổi chưa tới.
 * - 400 "no check-in found": check-out khi chưa check-in.
 * - 404: không thuộc lớp / buổi không còn.
 */
export function describeCheckInError(error: unknown, action: "check-in" | "check-out"): string {
  if (!(error instanceof ApiError)) return "Có lỗi xảy ra, vui lòng thử lại.";
  // Lớp lưu trữ (409 CLASS_ARCHIVED): backend đã có câu tiếng Việt, giữ nguyên (class-archived-errors.test.tsx).
  if (error.code === "CLASS_ARCHIVED") return error.message;
  if (error.status === 409) return "Chỉ điểm danh được trong ngày của buổi học, và buổi chưa bị huỷ hay kết thúc.";
  if (error.code === "ERR_SESSION_NOT_STARTED") return "Buổi học chưa bắt đầu.";
  if (error.status === 404) return "Không tìm thấy buổi học hoặc bạn không thuộc lớp này.";
  if (error.status === 403) return "Lớp đã lưu trữ hoặc bạn không có quyền điểm danh buổi này.";
  if (action === "check-out" && error.status === 400 && /no check-in/i.test(error.message)) {
    return "Bạn cần check-in trước khi check-out.";
  }
  return action === "check-in" ? "Không check-in được, vui lòng thử lại." : "Không check-out được, vui lòng thử lại.";
}
