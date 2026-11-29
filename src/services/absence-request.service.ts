/**
 * Xin phép vắng (backend #164, API_DOCUMENTATION.md "Xin phép vắng"): phụ huynh xin cho con vắng MỘT buổi học của lớp,
 * giảng viên lớp duyệt/từ chối. Duyệt thì điểm danh buổi đó của con thành `excused` (backend làm trong cùng transaction).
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

export interface AbsenceRequest {
  id: string;
  student_id: string;
  student_name: string;
  parent_id: string;
  parent_name: string;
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

export const absenceRequestService = {
  create: (childId: string, body: { session_id: string; reason: string }) =>
    businessRequest<AbsenceRequest>({ method: "POST", url: parentBase(childId), data: body }),

  listForChild: (childId: string, params: AbsenceListParams = {}) =>
    businessRequest<AbsenceRequestList>({ method: "GET", url: parentBase(childId), params: compactParams(params) }),

  cancel: (childId: string, requestId: string) =>
    businessRequest<AbsenceRequest>({ method: "POST", url: `${parentBase(childId)}/${requestId}/cancel`, data: {} }),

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
};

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
