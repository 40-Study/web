/**
 * Open-class service: lớp đang mở của một khoá, hiện ở trang khoá học trước khi mua.
 * Endpoint: GET /courses/:courseId/open-classes (khách vẫn gọi được, đăng nhập thì có `is_member`).
 */

import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";

export interface OpenClassTeacher {
  id: string;
  full_name: string;
}

/** Một lịch học lặp tuần. `day_of_week`: 0 = Chủ nhật (Go time.Weekday), 1 = Thứ 2. */
export interface OpenClassSchedule {
  day_of_week: number;
  /** "HH:MM". */
  start_time: string;
  end_time: string;
  room?: string | null;
  effective_from?: string | null;
  effective_until?: string | null;
}

export interface OpenClassNextSession {
  /** "YYYY-MM-DD". */
  date: string;
  start_time: string;
  end_time: string;
}

export interface OpenClass {
  id: string;
  name: string;
  description?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  /** null = không giới hạn. */
  max_students: number | null;
  student_count: number;
  /** null = không giới hạn. */
  seats_left: number | null;
  is_full: boolean;
  organization_name?: string | null;
  teachers: OpenClassTeacher[];
  schedules: OpenClassSchedule[];
  next_session: OpenClassNextSession | null;
  /** Người gọi đã ở trong lớp này (luôn false với khách). */
  is_member: boolean;
}

export const openClassService = {
  /**
   * GET /courses/:courseId/open-classes.
   *
   * Trả `null` khi backend trả 404 (backend cũ chưa có endpoint, hoặc khoá chưa xuất bản): web ẩn mục lớp và KHÔNG bắt
   * chọn lớp (contract class-selection, Web mục 6). Mọi lỗi khác (5xx, mất mạng) vẫn ném để UI báo "Thử lại".
   */
  list: async (courseId: string): Promise<OpenClass[] | null> => {
    try {
      const res = await api.get<{ message?: string; data: OpenClass[] | null }>(`/courses/${courseId}/open-classes`);
      return res.data.data ?? [];
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },
};
