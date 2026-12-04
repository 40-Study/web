/**
 * Mã lỗi của nhóm "Quản lý bài tập của giảng viên" (backend PR #251) và câu tiếng Việt dự phòng. Tách file như
 * qa8-teacher-error-codes.ts để bảng chính (error-messages.ts) chỉ thêm một dòng trải.
 */
export const ASSIGNMENT_MANAGE_CODE_MESSAGES: Record<string, string> = {
  ASSIGNMENT_NOT_OVERDUE: "Bài tập vẫn còn nhận bài (kể cả thời gian ân hạn / nộp muộn) nên chưa thể cho 0 điểm.",
  REMINDER_COOLDOWN: "Các học viên này vừa được nhắc trong 24 giờ qua. Mỗi học viên chỉ được nhắc 1 lần mỗi 24 giờ.",
  NOTHING_TO_REMIND: "Không còn học viên nào chưa nộp để nhắc.",
  STUDENT_NOT_IN_CLASS: "Có học viên không còn học trong lớp của bài tập này. Hãy tải lại danh sách.",
  EXTEND_NOT_LATER: "Hạn mới phải muộn hơn hạn nộp hiện tại.",
  ERR_INVALID_TIME_RANGE: "Hạn nộp phải sau thời điểm bắt đầu của bài.",
  ERR_INVALID_TIME: "Thời gian không hợp lệ. Hãy chọn lại.",
  EXTENSION_TOO_LONG: "Chỉ gia hạn được tối đa 30 ngày sau hạn nộp của bài.",
  EXTENSION_UNTIL_INVALID: "Hạn gia hạn phải ở tương lai và sau hạn nộp hiện tại của bài.",
  EXTENSION_REQUEST_NOT_PENDING: "Yêu cầu gia hạn này đã được xử lý. Hãy tải lại danh sách.",
  ASSIGNMENT_ALREADY_CLOSED: "Bài tập đã đóng nhận bài rồi.",
  ASSIGNMENT_NOT_CLOSED: "Bài tập đang mở nhận bài, không cần mở lại.",
  ASSIGNMENT_NO_CLASS: "Bài tập chưa gắn với lớp nào nên không dùng được thao tác này.",
  ASSIGNMENT_NOT_PUBLISHED: "Bài tập chưa công bố nên chưa dùng được thao tác này.",
  ASSIGNMENT_NOT_AUTO_JUDGED: "Chỉ bài lập trình mới chấm lại tự động được.",
  ERR_INVALID_FILTER: "Bộ lọc không hợp lệ. Hãy chọn lại bộ lọc.",
  PLATFORM_FEE_EXPIRED: "Tổ chức của lớp này đang hết hạn phí sàn nên tạm thời không thao tác được.",
};

/** Mã mà message tiếng Việt của backend nói cụ thể hơn câu dự phòng (vd. tên học viên): xét message trước. */
export const ASSIGNMENT_MANAGE_MESSAGE_FIRST_CODES: readonly string[] = ["STUDENT_NOT_IN_CLASS", "ERR_INVALID_FILTER"];
