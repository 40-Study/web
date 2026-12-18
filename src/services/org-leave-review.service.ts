/**
 * Duyệt đơn xin nghỉ của giảng viên từ khu tổ chức (GD2 W2b, ORG-2.8; backend GD2 B2b, API_DOCUMENTATION.md "Duyệt đơn xin
 * nghỉ của giảng viên"). Đây là đơn nghỉ của GIẢNG VIÊN (/leave-requests), khác đơn xin phép vắng của học viên
 * (/absence-requests). Dùng `businessRequest` để giữ `code` của 400/403/404/409 (ERR_SUBSTITUTE_BUSY, PLATFORM_FEE_EXPIRED...).
 */

import { businessRequest } from "./business-request";

export const TEACHER_LEAVE_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type TeacherLeaveStatus = (typeof TEACHER_LEAVE_STATUSES)[number];

export interface TeacherLeaveRequest {
  id: string;
  teacher_id: string;
  teacher_name?: string;
  session_id: string;
  class_id: string;
  class_name: string;
  organization_id?: string;
  session_number: number;
  /** YYYY-MM-DD */
  session_date: string;
  /** HH:MM */
  start_time: string;
  end_time: string;
  reason: string;
  status: TeacherLeaveStatus;
  substitute_teacher_id?: string;
  substitute_teacher_name?: string;
  review_note?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
  updated_at: string;
  /** Tổ chức quá hạn phí sàn: chỉ xem, duyệt/từ chối bị 403 PLATFORM_FEE_EXPIRED. */
  fee_locked?: boolean;
  /**
   * Chỉ ở danh sách / chi tiết của người duyệt, đơn pending: duyệt mà không chọn người dạy thay thì buổi bị huỷ (người xin nghỉ
   * đang dạy buổi). Vắng = buổi giữ nguyên (trợ giảng, đã có người khác dạy thay).
   */
  cancels_session_without_substitute?: boolean;
  /** Đơn đã duyệt: điều đã xảy ra với buổi (backend suy ra từ trạng thái hiện tại của buổi). Vắng với đơn chưa duyệt. */
  session_outcome?: LeaveSessionOutcome;
  /** YYYY-MM-DD: ngày buổi bù khi buổi bị huỷ; chỉ ở danh sách / chi tiết đơn của chính giảng viên, vắng khi huỷ không có bài để bù. */
  makeup_session_date?: string;
}

export type LeaveSessionOutcome = "substitute_assigned" | "session_cancelled" | "session_unchanged";

export interface TeacherLeaveRequestList {
  items: TeacherLeaveRequest[];
  total: number;
  page: number;
  page_size: number;
}

export interface OrgLeaveFilter {
  status?: TeacherLeaveStatus | "";
  teacher_id?: string;
  /** Ngày của buổi xin nghỉ, YYYY-MM-DD, gồm cả hai đầu. */
  from?: string;
  to?: string;
  page?: number;
  page_size?: number;
}

export interface LeaveSubstituteCandidate {
  id: string;
  user_name: string;
  full_name?: string;
  avatar_url?: string;
  /** Có buổi khác trùng giờ: chọn người này thì duyệt trả 409 ERR_SUBSTITUTE_BUSY. */
  busy: boolean;
}

export interface ApproveLeaveInput {
  substitute_teacher_id?: string;
  note?: string;
}

function compact(params: Record<string, string | number | undefined>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") out[key] = value;
  }
  return out;
}

export const orgLeaveReviewService = {
  /** GET /leave-requests?organization_id=… — cần ORG_LEAVE_APPROVE ở tổ chức đó (403 ERR_FORBIDDEN nếu không). */
  list: (orgId: string, filter: OrgLeaveFilter) =>
    businessRequest<TeacherLeaveRequestList>({
      method: "GET",
      url: "/leave-requests",
      params: compact({ organization_id: orgId, ...filter }),
    }),

  get: (requestId: string) => businessRequest<TeacherLeaveRequest>({ method: "GET", url: `/leave-requests/${requestId}` }),

  substituteCandidates: (requestId: string, keyword: string) =>
    businessRequest<{ items: LeaveSubstituteCandidate[] }>({
      method: "GET",
      url: `/leave-requests/${requestId}/substitute-candidates`,
      params: compact({ keyword: keyword.trim() }),
    }).then((r) => r.items ?? []),

  approve: (requestId: string, input: ApproveLeaveInput) => {
    const data: ApproveLeaveInput = {};
    if (input.substitute_teacher_id) data.substitute_teacher_id = input.substitute_teacher_id;
    const note = input.note?.trim();
    if (note) data.note = note;
    return businessRequest<TeacherLeaveRequest>({ method: "POST", url: `/leave-requests/${requestId}/approve`, data });
  },

  reject: (requestId: string, note: string) =>
    businessRequest<TeacherLeaveRequest>({ method: "POST", url: `/leave-requests/${requestId}/reject`, data: { note: note.trim() } }),
};
