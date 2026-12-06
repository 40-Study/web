import { ApiError } from "@/lib/errors";
import { HAS_VIETNAMESE_DIACRITICS, getErrorMessage } from "@/lib/error-messages";
import { describeRoomAssignError } from "@/lib/org-rooms";

/** Nơi lỗi phát sinh: cùng một 409 nghĩa khác nhau khi sinh buổi hàng loạt. */
export type ScheduleErrorContext = "schedule" | "session" | "generate";

const OVERLAP_MESSAGE = "Lịch bị trùng với một buổi học khác của lớp hoặc của giảng viên lớp. Hãy chọn thời gian khác.";
const GENERATE_NOTHING_NEW_MESSAGE =
  "Không có buổi mới để tạo: các buổi trong khoảng ngày này đã tồn tại hoặc bị trùng giờ với buổi học khác.";

// Backend trả các câu tiếng Anh này (400) ở schedule_service.go; bảng chung của error-messages.ts không có,
// nên không map thì giáo viên chỉ thấy câu "Yêu cầu không hợp lệ" mà không biết phải làm gì.
const BACKEND_MESSAGES: Record<string, string> = {
  "no recurring schedules found for this class": "Lớp chưa có lịch học hằng tuần. Hãy thêm lịch học trước khi sinh buổi học.",
  "no sessions generated for the given date range": "Không có ngày nào trong khoảng này khớp với lịch học hằng tuần đang áp dụng.",
  "date range for generating sessions is too long": "Chỉ sinh buổi học trong tối đa 1 năm mỗi lần.",
};

/** Mã 409 của sửa/tạo lịch tuần: backend đã viết trọn câu tiếng Việt (kèm ngày hoặc lớp trùng), không bọc thêm. */
const SCHEDULE_CONFLICT_CODES = new Set(["SCHEDULE_CHANGE_CONFLICT", "SCHEDULE_TEACHER_OVERLAP"]);

/** "2026-12-14" -> "14/12/2026". */
function formatIsoDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : day;
}

/** Câu cho 409 SCHEDULE_CHANGE_CONFLICT / SCHEDULE_TEACHER_OVERLAP; undefined khi không phải hai mã này. */
function describeScheduleConflict(error: ApiError): string | undefined {
  if (!SCHEDULE_CONFLICT_CODES.has(error.code)) return undefined;
  const message = (error.serverMessage ?? error.message).trim();
  if (HAS_VIETNAMESE_DIACRITICS.test(message)) return message;
  // Body không có câu tiếng Việt: tự dựng từ chi tiết có cấu trúc.
  const dates = error.responseBody?.conflict_dates;
  if (error.code === "SCHEDULE_CHANGE_CONFLICT" && Array.isArray(dates) && dates.length > 0) {
    return `Không thể đổi lịch vì các buổi ngày ${dates.map((d) => formatIsoDay(String(d))).join(", ")} sẽ trùng giờ. Chưa có buổi nào bị thay đổi.`;
  }
  return error.code === "SCHEDULE_TEACHER_OVERLAP"
    ? "Lịch trùng giờ với lịch tuần của lớp khác mà giảng viên cũng dạy. Hãy chọn giờ khác."
    : OVERLAP_MESSAGE;
}

/**
 * Câu tiếng Việt cho lỗi của API lịch học/buổi học. 409 trùng giờ được nói rõ kèm chi tiết backend
 * (câu đã là tiếng Việt: "buổi học trùng giờ với một buổi khác…"); lớp lưu trữ (409 CLASS_ARCHIVED) và mọi lỗi
 * khác đi qua bảng chung `getErrorMessage`.
 */
export function describeScheduleError(error: unknown, context: ScheduleErrorContext = "schedule"): string {
  // GD1 B1d: trùng phòng / phòng không dùng được nói rõ, không gộp vào câu trùng giờ chung của 409.
  const room = describeRoomAssignError(error);
  if (room) return room;
  if (error instanceof ApiError) {
    const conflict = describeScheduleConflict(error);
    if (conflict) return conflict;
    const known = BACKEND_MESSAGES[error.message.trim().toLowerCase()];
    if (known) return known;
    if (error.status === 409 && error.code !== "CLASS_ARCHIVED") {
      if (context === "generate") return GENERATE_NOTHING_NEW_MESSAGE;
      const detail = HAS_VIETNAMESE_DIACRITICS.test(error.message) ? error.message.trim() : "";
      return detail ? `Trùng lịch: ${detail}. Hãy chọn thời gian khác.` : OVERLAP_MESSAGE;
    }
  }
  return getErrorMessage(error);
}
