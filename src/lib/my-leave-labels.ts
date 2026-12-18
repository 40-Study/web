/**
 * Nhãn và câu lỗi tiếng Việt của "Đơn xin nghỉ của tôi" (giảng viên tự xin nghỉ một buổi dạy, /me/leave-requests).
 * Phía duyệt của tổ chức có bảng riêng ở app/(org)/org/leave-requests/_lib/leave-labels.ts.
 */
import { ApiError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";
import type { TeacherLeaveRequest, TeacherLeaveStatus } from "@/services/org-leave-review.service";

type BadgeVariant = "default" | "success" | "warning" | "destructive" | "outline";

export const MY_LEAVE_STATUS_LABEL: Record<TeacherLeaveStatus, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Bị từ chối",
  cancelled: "Đã rút",
};

const MY_LEAVE_STATUS_VARIANT: Record<TeacherLeaveStatus, BadgeVariant> = {
  pending: "warning",
  approved: "success",
  rejected: "destructive",
  cancelled: "outline",
};

/** Bộ lọc trạng thái: mặc định "Chờ duyệt", "" = tất cả. */
export const MY_LEAVE_STATUS_FILTERS: readonly { value: TeacherLeaveStatus | ""; label: string }[] = [
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Bị từ chối" },
  { value: "cancelled", label: "Đã rút" },
  { value: "", label: "Tất cả" },
];

export function myLeaveStatusLabel(status: string): string {
  return MY_LEAVE_STATUS_LABEL[status as TeacherLeaveStatus] ?? status;
}

export function myLeaveStatusVariant(status: string): BadgeVariant {
  return MY_LEAVE_STATUS_VARIANT[status as TeacherLeaveStatus] ?? "outline";
}

/**
 * Kết quả của đơn bằng một câu cho giảng viên: duyệt có / không người dạy thay, bị từ chối kèm ghi chú. `null` khi còn chờ
 * duyệt hoặc đã rút (không có kết quả để nói).
 */
export function myLeaveOutcome(request: Pick<TeacherLeaveRequest, "status" | "substitute_teacher_name" | "substitute_teacher_id" | "review_note">): string | null {
  if (request.status === "approved") {
    const substitute = request.substitute_teacher_name?.trim();
    if (substitute) return `Đã được duyệt. ${substitute} sẽ dạy thay buổi này.`;
    if (request.substitute_teacher_id) return "Đã được duyệt. Đã có người dạy thay buổi này.";
    return "Đã được duyệt, chưa có người dạy thay. Tổ chức sẽ sắp xếp người dạy buổi này.";
  }
  if (request.status === "rejected") {
    const note = request.review_note?.trim();
    return note ? `Đơn bị từ chối. Lý do: ${note}` : "Đơn bị từ chối. Bạn vẫn phụ trách buổi này.";
  }
  return null;
}

/**
 * Câu cho toast sau khi gửi đơn, theo phản hồi của POST /me/leave-requests. Lớp cá nhân không có tổ chức duyệt: người chịu trách nhiệm
 * về buổi (giảng viên chính duy nhất, người dạy thay hiện tại) được duyệt ngay và buổi đổi luôn; người khác (trợ giảng) vẫn chờ chủ lớp.
 */
export function describeLeaveSubmitResult(
  request: Pick<TeacherLeaveRequest, "status" | "session_outcome" | "substitute_teacher_name">,
  personalClass: boolean
): string {
  if (request.status !== "approved") {
    return personalClass ? "Đã gửi đơn xin nghỉ. Đơn đang chờ chủ lớp duyệt." : "Đã gửi đơn xin nghỉ. Đơn đang chờ tổ chức duyệt.";
  }
  switch (request.session_outcome) {
    case "session_cancelled":
      return "Đã gửi và được duyệt ngay. Buổi học đã bị huỷ, bài học dồn sang buổi sau; học viên và phụ huynh đã được báo.";
    case "substitute_assigned": {
      const name = request.substitute_teacher_name?.trim();
      return name ? `Đã gửi và được duyệt ngay. ${name} sẽ dạy thay buổi này.` : "Đã gửi và được duyệt ngay. Buổi đã giao cho người dạy thay.";
    }
    default:
      return "Đã gửi và được duyệt ngay. Buổi học giữ nguyên.";
  }
}

/** Câu tiếng Việt cho lỗi nghiệp vụ khi gửi / rút / tải đơn (mã từ API_DOCUMENTATION.md, mục đơn xin nghỉ của giảng viên). */
const MY_LEAVE_ERROR_MESSAGES: Record<string, string> = {
  ERR_LEAVE_REQUEST_DUPLICATE: "Bạn đã có một đơn xin nghỉ còn hiệu lực cho buổi này. Hãy rút đơn cũ trước nếu muốn gửi lại.",
  ERR_LEAVE_REQUEST_NOT_PENDING: "Đơn này đã được xử lý hoặc đã rút nên không rút được nữa. Danh sách đã được làm mới.",
  ERR_SESSION_ALREADY_ENDED: "Buổi học đã kết thúc nên không thể xin nghỉ.",
  ERR_SESSION_CANCELLED: "Buổi học đã bị huỷ nên không cần xin nghỉ.",
  ERR_INVALID_SUBSTITUTE: "Người dạy thay phải là giảng viên khác bạn và thuộc tổ chức của lớp. Hãy chọn người khác hoặc bỏ trống.",
  ERR_VALIDATION: "Vui lòng nhập lý do xin nghỉ (tối đa 1000 ký tự).",
  ERR_NOT_FOUND: "Không tìm thấy buổi học hoặc đơn này. Có thể buổi đã bị xoá hoặc bạn không còn phụ trách lớp.",
};

export function describeMyLeaveError(error: unknown, fallback = "Không thực hiện được thao tác. Vui lòng thử lại."): string {
  if (error instanceof ApiError && MY_LEAVE_ERROR_MESSAGES[error.code]) return MY_LEAVE_ERROR_MESSAGES[error.code];
  return getErrorMessage(error, fallback);
}

export const MY_LEAVE_REASON_MAX = 1000;
