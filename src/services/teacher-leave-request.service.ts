/**
 * Đơn xin nghỉ của CHÍNH giảng viên đang đăng nhập (/me/leave-requests). Duyệt/từ chối nằm ở khu tổ chức
 * (org-leave-review.service.ts, /leave-requests). Dùng `businessRequest` để giữ `code` của 400/403/404/409
 * (ERR_LEAVE_REQUEST_DUPLICATE, ERR_INVALID_SUBSTITUTE, ERR_SESSION_ALREADY_ENDED...).
 */

import { businessRequest } from "./business-request";
import type { TeacherLeaveRequest, TeacherLeaveRequestList, TeacherLeaveStatus } from "./org-leave-review.service";

export interface CreateTeacherLeaveRequestDTO {
  session_id: string;
  reason: string;
  substitute_teacher_id?: string;
}

export interface MyLeaveFilter {
  status?: TeacherLeaveStatus | "";
  page?: number;
  page_size?: number;
}

export const teacherLeaveRequestService = {
  /** POST /me/leave-requests — giảng viên xin nghỉ một buổi dạy (đơn mới luôn "pending"); quản trị duyệt ở /leave-requests. */
  create: (data: CreateTeacherLeaveRequestDTO) => {
    const body: CreateTeacherLeaveRequestDTO = { session_id: data.session_id, reason: data.reason.trim() };
    if (data.substitute_teacher_id) body.substitute_teacher_id = data.substitute_teacher_id;
    return businessRequest<TeacherLeaveRequest>({ method: "POST", url: "/me/leave-requests", data: body });
  },

  /** GET /me/leave-requests?status=&page=&page_size= — chỉ đơn của chính người gọi. */
  list: (filter: MyLeaveFilter = {}) => {
    const params: Record<string, string | number> = {};
    if (filter.status) params.status = filter.status;
    if (filter.page) params.page = filter.page;
    if (filter.page_size) params.page_size = filter.page_size;
    return businessRequest<TeacherLeaveRequestList>({ method: "GET", url: "/me/leave-requests", params });
  },

  /** POST /me/leave-requests/:id/cancel — rút đơn còn chờ duyệt (409 ERR_LEAVE_REQUEST_NOT_PENDING nếu đã xử lý). */
  cancel: (id: string) => businessRequest<TeacherLeaveRequest>({ method: "POST", url: `/me/leave-requests/${id}/cancel` }),
};
