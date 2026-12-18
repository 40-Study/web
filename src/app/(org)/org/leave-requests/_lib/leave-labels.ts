import { ApiError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";
import type { TeacherLeaveStatus } from "@/services/org-leave-review.service";

type BadgeVariant = "default" | "success" | "warning" | "destructive" | "outline";

export const LEAVE_STATUS_LABEL: Record<TeacherLeaveStatus, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Đã từ chối",
  cancelled: "Giảng viên đã rút",
};

export const LEAVE_STATUS_VARIANT: Record<TeacherLeaveStatus, BadgeVariant> = {
  pending: "warning",
  approved: "success",
  rejected: "destructive",
  cancelled: "outline",
};

/** Bộ lọc trạng thái: mặc định "Chờ duyệt" (việc cần làm), "" = tất cả. */
export const LEAVE_STATUS_FILTERS: readonly { value: TeacherLeaveStatus | ""; label: string }[] = [
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Đã từ chối" },
  { value: "cancelled", label: "Đã rút" },
  { value: "", label: "Tất cả" },
];

export function leaveStatusLabel(status: string): string {
  return LEAVE_STATUS_LABEL[status as TeacherLeaveStatus] ?? status;
}

export function leaveStatusVariant(status: string): BadgeVariant {
  return LEAVE_STATUS_VARIANT[status as TeacherLeaveStatus] ?? "outline";
}

export const LEAVE_FEE_LOCKED_MESSAGE =
  "Tổ chức đang quá hạn phí sàn nên chỉ xem được đơn nghỉ. Duyệt và từ chối sẽ mở lại sau khi gia hạn phí sàn.";
export const LEAVE_FORBIDDEN_MESSAGE = "Vai trò hiện tại không có quyền duyệt đơn nghỉ của tổ chức này.";

/** Câu tiếng Việt cho lỗi nghiệp vụ khi duyệt / từ chối / tải đơn (mã từ API_DOCUMENTATION.md, mục duyệt đơn nghỉ). */
const LEAVE_ERROR_MESSAGES: Record<string, string> = {
  ERR_SUBSTITUTE_BUSY: "Người dạy thay đã có buổi dạy khác trùng giờ. Hãy chọn người khác.",
  ERR_SESSION_HAS_SUBSTITUTE: "Buổi này đã có giảng viên khác dạy thay. Hãy giữ người đó hoặc chọn lại.",
  ERR_INVALID_SUBSTITUTE: "Người dạy thay phải là giảng viên khác người xin nghỉ và thuộc tổ chức của lớp.",
  ERR_LEAVE_REQUEST_NOT_PENDING: "Đơn này đã được xử lý hoặc giảng viên đã rút đơn. Danh sách đã được làm mới.",
  ERR_CLASS_ARCHIVED: "Lớp đã lưu trữ nên không duyệt được đơn. Bạn vẫn có thể từ chối.",
  ERR_SESSION_CANCELLED: "Buổi học đã bị huỷ nên không duyệt được đơn. Hãy từ chối đơn này.",
  ERR_SESSION_ALREADY_ENDED: "Buổi học đã kết thúc nên không duyệt được đơn. Hãy từ chối đơn này.",
  ERR_SESSION_STARTED_NEEDS_SUBSTITUTE:
    "Buổi học đã bắt đầu nên không huỷ được. Hãy chọn người dạy thay để duyệt, hoặc từ chối đơn này.",
  ERR_LEAVE_SELF_REVIEW: "Bạn không thể tự duyệt đơn xin nghỉ của chính mình.",
  PLATFORM_FEE_EXPIRED: LEAVE_FEE_LOCKED_MESSAGE,
  ERR_FORBIDDEN: LEAVE_FORBIDDEN_MESSAGE,
  ERR_NOT_FOUND: "Không tìm thấy đơn này. Có thể lớp đã bị xoá hoặc đơn không thuộc tổ chức của bạn.",
};

export function describeLeaveError(error: unknown, fallback = "Không thực hiện được thao tác. Vui lòng thử lại."): string {
  if (error instanceof ApiError && LEAVE_ERROR_MESSAGES[error.code]) return LEAVE_ERROR_MESSAGES[error.code];
  return getErrorMessage(error, fallback);
}

/**
 * Lỗi "ngõ cụt": đơn không còn xử lý được ở dialog này (đã xử lý ở nơi khác, tổ chức quá hạn phí sàn, lớp lưu trữ, buổi đã
 * huỷ/kết thúc). ERR_SESSION_STARTED_NEEDS_SUBSTITUTE KHÔNG nằm ở đây: đơn vẫn pending và chọn được người dạy thay, nên dialog giữ
 * nguyên và nhắc chọn người dạy thay. Nơi gọi đóng dialog + chi tiết, báo toast và làm mới danh sách thay vì để người dùng bấm lại.
 */
const LEAVE_DEAD_END_CODES = new Set([
  "ERR_LEAVE_REQUEST_NOT_PENDING",
  "PLATFORM_FEE_EXPIRED",
  "ERR_CLASS_ARCHIVED",
  "ERR_SESSION_CANCELLED",
  "ERR_SESSION_ALREADY_ENDED",
  "ERR_NOT_FOUND",
]);

export function isLeaveDeadEnd(error: unknown): boolean {
  return error instanceof ApiError && LEAVE_DEAD_END_CODES.has(error.code);
}

export function isLeaveErrorCode(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code;
}

export function teacherDisplayName(c: { full_name?: string; user_name: string }): string {
  return c.full_name?.trim() || c.user_name?.trim() || "Giảng viên";
}
