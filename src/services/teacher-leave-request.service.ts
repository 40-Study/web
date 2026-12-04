import { api } from "@/lib/api-client";

type R<T> = { message: string; data: T };

export interface CreateTeacherLeaveRequestDTO {
  session_id: string;
  reason: string;
  substitute_teacher_id?: string;
}

export const teacherLeaveRequestService = {
  /** POST /me/leave-requests — giảng viên xin nghỉ một buổi dạy; quản trị duyệt ở /leave-requests. */
  create: (data: CreateTeacherLeaveRequestDTO) =>
    api.post<R<{ id: string }>>("/me/leave-requests", data).then((r) => r.data.data),
};
