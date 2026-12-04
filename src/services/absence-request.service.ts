/**
 * Xin phép vắng (backend #164, API_DOCUMENTATION.md "Xin phép vắng"): phụ huynh xin cho con, hoặc học sinh tự xin, vắng MỘT
 * buổi học của lớp (chỉ trước giờ bắt đầu buổi); giảng viên lớp duyệt/từ chối. Duyệt thì điểm danh buổi đó thành `excused`
 * nếu chưa điểm danh hoặc đang vắng (backend làm trong cùng transaction). Trước khi gửi gọi `preview` để xem cảnh báo nghỉ
 * nhiều; có cảnh báo thì phải gửi kèm `confirm_warnings: true` (không thì 409 ERR_ABSENCE_CONFIRM_REQUIRED).
 */

import { ApiError } from "@/lib/errors";
import { businessRequest } from "./business-request";

export type AbsenceRequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export const ABSENCE_STATUS_LABEL: Record<AbsenceRequestStatus, string> = {
  pending: "Chờ duyệt",
  approved: "Đã cho phép",
  rejected: "Bị từ chối",
  cancelled: "Đã huỷ",
};

/** Lý do tối đa (dto.CreateAbsenceRequestDTO `max=1000`). */
export const ABSENCE_REASON_MAX = 1000;

export type AbsenceRequesterRole = "PARENT" | "STUDENT";

export type AbsenceWarningCode = "MONTHLY_ABSENCES" | "CLASS_ABSENCE_RATE" | "CONSECUTIVE_ABSENCES";

export interface AbsenceWarning {
  code: AbsenceWarningCode | string;
  /** Câu tiếng Việt backend viết sẵn để hiển thị. */
  message: string;
}

/** Thống kê vắng của học sinh TÍNH CẢ buổi đang xin (backend dto.AbsenceStatsDTO). */
export interface AbsenceStats {
  /** YYYY-MM của buổi */
  month: string;
  month_absences: number;
  class_sessions: number;
  class_absences: number;
  /** 0..1 */
  class_absence_rate: number;
  consecutive_absences: number;
  warnings: AbsenceWarning[];
}

/** GET .../absence-requests/preview?session_id= */
export interface AbsencePreview {
  session_id: string;
  class_id: string;
  class_name: string;
  session_number: number;
  session_date: string;
  start_time: string;
  end_time: string;
  absence_stats: AbsenceStats;
}

export interface CreateAbsenceBody {
  session_id: string;
  reason: string;
  confirm_warnings?: boolean;
}

export interface AbsenceRequest {
  id: string;
  student_id: string;
  student_name: string;
  /** Chỉ có khi phụ huynh gửi. */
  parent_id?: string | null;
  /** Rỗng khi học sinh tự gửi. */
  parent_name: string;
  /** Backend cũ chưa trả: coi như PARENT. */
  requester_id?: string;
  requester_role?: AbsenceRequesterRole;
  requester_name?: string;
  session_id: string;
  class_id: string;
  class_name: string;
  session_number: number;
  /** YYYY-MM-DD */
  session_date: string;
  /** HH:MM */
  start_time: string;
  end_time: string;
  reason: string;
  status: AbsenceRequestStatus;
  review_note?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  /** Chỉ có ở đơn pending. */
  absence_stats?: AbsenceStats | null;
  /** Chỉ có ở phản hồi duyệt: false = điểm danh đã có mặt/đi muộn/có phép nên giữ nguyên. */
  attendance_updated?: boolean;
}

/** Đơn do học sinh tự gửi (backend cũ không có requester_role = phụ huynh gửi). */
export function isStudentRequested(r: Pick<AbsenceRequest, "requester_role">): boolean {
  return r.requester_role === "STUDENT";
}

export interface AbsenceRequestList {
  items: AbsenceRequest[];
  total: number;
  page: number;
  page_size: number;
}

export interface AbsenceListParams {
  status?: AbsenceRequestStatus | "";
  class_id?: string;
  page?: number;
  page_size?: number;
}

/** Bỏ tham số rỗng: không gửi `status=` / `class_id=` trống (backend coi status sai là 400 ERR_INVALID_STATUS). */
function compactParams(params: AbsenceListParams): Record<string, string | number> {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")) as Record<
    string,
    string | number
  >;
}

const parentBase = (childId: string) => `/parent/children/${childId}/absence-requests`;
const studentBase = "/student/absence-requests";

export const absenceRequestService = {
  previewForChild: (childId: string, sessionId: string) =>
    businessRequest<AbsencePreview>({ method: "GET", url: `${parentBase(childId)}/preview`, params: { session_id: sessionId } }),

  create: (childId: string, body: CreateAbsenceBody) =>
    businessRequest<AbsenceRequest>({ method: "POST", url: parentBase(childId), data: body }),

  listForChild: (childId: string, params: AbsenceListParams = {}) =>
    businessRequest<AbsenceRequestList>({ method: "GET", url: parentBase(childId), params: compactParams(params) }),

  cancel: (childId: string, requestId: string) =>
    businessRequest<AbsenceRequest>({ method: "POST", url: `${parentBase(childId)}/${requestId}/cancel`, data: {} }),

  /** Học sinh tự xin phép (active_role STUDENT). */
  previewForStudent: (sessionId: string) =>
    businessRequest<AbsencePreview>({ method: "GET", url: `${studentBase}/preview`, params: { session_id: sessionId } }),

  createForStudent: (body: CreateAbsenceBody) =>
    businessRequest<AbsenceRequest>({ method: "POST", url: studentBase, data: body }),

  listForStudent: (params: AbsenceListParams = {}) =>
    businessRequest<AbsenceRequestList>({ method: "GET", url: studentBase, params: compactParams(params) }),

  cancelForStudent: (requestId: string) =>
    businessRequest<AbsenceRequest>({ method: "POST", url: `${studentBase}/${requestId}/cancel`, data: {} }),

  /** Giảng viên: không có `class_id` = mọi lớp mình được phân công. */
  listForTeacher: (params: AbsenceListParams = {}) =>
    businessRequest<AbsenceRequestList>({ method: "GET", url: "/absence-requests", params: compactParams(params) }),

  review: (requestId: string, decision: "approve" | "reject", note?: string) =>
    businessRequest<AbsenceRequest>({
      method: "POST",
      url: `/absence-requests/${requestId}/${decision}`,
      data: note?.trim() ? { note: note.trim() } : {},
    }),
};

const ABSENCE_ERROR_MESSAGES: Record<string, string> = {
  ERR_ABSENCE_REQUEST_DUPLICATE: "Đã có đơn xin phép đang chờ duyệt cho buổi này (có thể do phụ huynh khác gửi).",
  ERR_ABSENCE_ALREADY_APPROVED: "Buổi học này đã được giảng viên cho phép vắng.",
  ERR_SESSION_CANCELLED: "Buổi học này đã bị huỷ.",
  ERR_ABSENCE_REQUEST_NOT_PENDING: "Đơn này đã được xử lý trước đó.",
  ERR_CHILD_NOT_LINKED: "Bạn chưa liên kết (hoặc liên kết chưa kích hoạt) với tài khoản này.",
  ERR_NOT_FOUND: "Không tìm thấy buổi học hoặc đơn xin phép (con có thể đã rời lớp).",
  ERR_FORBIDDEN: "Bạn không có quyền điểm danh lớp này nên không duyệt được đơn.",
  ERR_CLASS_ARCHIVED: "Lớp đã lưu trữ, chỉ được xem.",
  ERR_INVALID_STATUS: "Bộ lọc trạng thái không hợp lệ.",
  ERR_VALIDATION: "Nội dung chưa hợp lệ: lý do bắt buộc, lý do và ghi chú không quá 1000 ký tự.",
  ERR_SESSION_ALREADY_STARTED: "Buổi học đã bắt đầu hoặc đã diễn ra, chỉ xin phép được trước giờ học.",
  ERR_ABSENCE_CONFIRM_REQUIRED: "Cần xác nhận cảnh báo nghỉ nhiều trước khi gửi đơn.",
  ERR_ABSENCE_NOT_REQUESTER: "Chỉ người gửi đơn mới huỷ được đơn này.",
  NOT_STUDENT: "Chức năng này chỉ dành cho tài khoản học sinh.",
};

export const ABSENCE_CONFIRM_REQUIRED = "ERR_ABSENCE_CONFIRM_REQUIRED";

/** `absence_stats` đi kèm 409 ERR_ABSENCE_CONFIRM_REQUIRED (null nếu lỗi khác hoặc thiếu dữ liệu). */
export function absenceStatsFromError(error: unknown): AbsenceStats | null {
  if (!(error instanceof ApiError) || error.code !== ABSENCE_CONFIRM_REQUIRED) return null;
  const stats = error.responseBody?.absence_stats;
  if (!stats || typeof stats !== "object" || !Array.isArray((stats as AbsenceStats).warnings)) return null;
  return stats as AbsenceStats;
}

export function absenceErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const known = ABSENCE_ERROR_MESSAGES[error.code];
    if (known) return known;
  }
  return fallback;
}

export function isAbsenceErrorCode(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code;
}
