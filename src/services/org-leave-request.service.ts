import { api } from "@/lib/api-client";

type R<T> = { message: string; data: T };

export type OrgLeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export const ORG_LEAVE_STATUS_LABEL: Record<OrgLeaveStatus, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Đã từ chối",
  cancelled: "Giảng viên đã rút",
};

/** Đơn xin nghỉ một buổi dạy của giảng viên (backend TeacherLeaveRequestDTO). */
export interface OrgLeaveRequest {
  id: string;
  teacher_id: string;
  teacher_name?: string;
  session_id: string;
  class_id: string;
  class_name: string;
  session_number: number;
  /** YYYY-MM-DD */
  session_date: string;
  start_time: string;
  end_time: string;
  reason: string;
  status: OrgLeaveStatus;
  substitute_teacher_id?: string;
  substitute_teacher_name?: string;
  review_note?: string;
  reviewed_at?: string;
  created_at: string;
}

export interface OrgLeaveList {
  items: OrgLeaveRequest[];
  total: number;
  page: number;
  page_size: number;
}

export interface OrgLeaveListParams {
  status?: OrgLeaveStatus | "";
  class_id?: string;
  page?: number;
  page_size?: number;
}

export const orgLeaveRequestService = {
  /** GET /organizations/:orgId/leave-requests — đơn của giảng viên thuộc lớp của đúng tổ chức (ORG_LEAVE_APPROVE). */
  list: (orgId: string, params: OrgLeaveListParams = {}) =>
    api
      .get<R<OrgLeaveList>>(`/organizations/${orgId}/leave-requests`, {
        params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined)),
      })
      .then((r) => ({ ...r.data.data, items: r.data.data.items ?? [] })),

  /** POST /leave-requests/:id/approve — người dạy thay tuỳ chọn (không gửi = giữ người giảng viên đã đề xuất, nếu có). */
  approve: (requestId: string, body: { substitute_teacher_id?: string; note?: string }) =>
    api.post<R<OrgLeaveRequest>>(`/leave-requests/${requestId}/approve`, body).then((r) => r.data.data),

  /** POST /leave-requests/:id/reject — ghi chú bắt buộc. */
  reject: (requestId: string, note: string) =>
    api.post<R<OrgLeaveRequest>>(`/leave-requests/${requestId}/reject`, { note }).then((r) => r.data.data),
};
