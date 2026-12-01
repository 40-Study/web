/**
 * Đăng ký nhận thông báo khai giảng của khoá học theo lớp (contract course-delivery-mode, Backend 3).
 * Endpoint: GET / POST / DELETE /courses/:courseId/intake-subscription (cần đăng nhập), trả `{ data: { subscribed } }`.
 */

import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";

interface IntakeResponse {
  data: { subscribed: boolean };
}

const path = (courseId: string) => `/courses/${courseId}/intake-subscription`;

export const courseIntakeService = {
  /**
   * `null` khi backend trả 404 (backend cũ chưa có endpoint, hoặc khoá chưa xuất bản): web ẩn nút đăng ký.
   * Mọi lỗi khác (5xx, mất mạng) vẫn ném để UI báo "Thử lại".
   */
  get: async (courseId: string): Promise<boolean | null> => {
    try {
      const res = await api.get<IntakeResponse>(path(courseId));
      return Boolean(res.data.data?.subscribed);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  /** Idempotent: tạo đăng ký hoặc đặt lại "đã báo". 409 COURSE_HAS_OPEN_CLASS / ALREADY_ENROLLED, 400 COURSE_NOT_COHORT. */
  subscribe: async (courseId: string): Promise<boolean> => {
    const res = await api.post<IntakeResponse>(path(courseId));
    return Boolean(res.data.data?.subscribed);
  },

  unsubscribe: async (courseId: string): Promise<boolean> => {
    const res = await api.delete<IntakeResponse>(path(courseId));
    return Boolean(res.data.data?.subscribed);
  },
};
