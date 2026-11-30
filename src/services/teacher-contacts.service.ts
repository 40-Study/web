/**
 * Danh bạ nhắn tin của giáo viên: `GET /teachers/me/contacts` (plans/261130-teacher-new-conversation, phase 01 §3).
 * Chỉ vai TEACHER gọi được, vai khác nhận 403 `NOT_TEACHER`.
 */
import { api } from "@/lib/api-client";

type R<T> = { message: string; data: T };

export type TeacherContactKind = "student" | "parent";

/** Một khoá/lớp mà người này gắn với giáo viên. `course_*`/`class_*` có thể null (lớp không gắn khoá, khoá không có lớp). */
export interface TeacherContactContextDTO {
  course_id?: string | null;
  course_name?: string | null;
  class_id?: string | null;
  class_name?: string | null;
  completed: boolean;
}

export interface TeacherContactChildDTO {
  user_id: string;
  name: string;
}

export interface TeacherContactDTO {
  user_id: string;
  kind: TeacherContactKind;
  name: string;
  user_name?: string;
  avatar?: string | null;
  is_online?: boolean;
  /** Backend hợp đồng chưa có trường này; nếu có thì dùng để hiện "Đã chặn" ngay cả khi chưa có hội thoại cũ. */
  is_blocked?: boolean;
  contexts: TeacherContactContextDTO[];
  children: TeacherContactChildDTO[];
}

export interface TeacherContactFilterCourseDTO {
  id: string;
  name: string;
}

export interface TeacherContactFilterClassDTO {
  id: string;
  name: string;
  course_id?: string | null;
}

export interface TeacherContactsResponse {
  contacts: TeacherContactDTO[];
  total: number;
  filters: {
    courses: TeacherContactFilterCourseDTO[];
    classes: TeacherContactFilterClassDTO[];
  };
}

export interface TeacherContactsParams {
  q?: string;
  kind?: TeacherContactKind | "all";
  class_id?: string;
  course_id?: string;
  limit?: number;
}

export const teacherContactsService = {
  getContacts: (params?: TeacherContactsParams) =>
    api
      .get<R<TeacherContactsResponse>>("/teachers/me/contacts", { params })
      .then((r) => r.data.data),
};
