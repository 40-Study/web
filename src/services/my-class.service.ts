/**
 * "Lớp của tôi trong khoá": GET /courses/:courseId/my-class (cần đăng nhập).
 * Khác open-classes (chỉ lớp ĐANG MỞ): endpoint này thấy cả lớp đã kết thúc / đã lưu trữ của học viên.
 */

import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";

export interface MyClass {
  class_id: string;
  class_name: string;
  status: string;
  /** Lớp đã qua ngày kết thúc. */
  is_ended: boolean;
  /** Trung tâm của lớp đang hết hạn phí sàn: lớp tạm khoá với học viên. */
  partner_locked?: boolean;
}

/** Một dòng của GET /me/classes: lớp học viên đang học; lớp không gắn khoá thì không có course_id/course_title. */
export interface MyClassListItem extends MyClass {
  course_id?: string | null;
  course_title?: string | null;
}

/**
 * `supported: false` = backend cũ chưa có endpoint (404): nơi dùng quay về `is_member` của open-classes.
 * `myClass: null` = học viên không ở lớp nào của khoá.
 */
export type MyClassResult = { supported: true; myClass: MyClass | null } | { supported: false };

export const myClassService = {
  /** Mọi lớp học viên đang học (kể cả lớp không gắn khoá và nhiều lớp cùng khoá): GET /me/classes. */
  list: async (): Promise<MyClassListItem[]> => {
    const res = await api.get<{ data: MyClassListItem[] | null }>("/me/classes");
    return res.data.data ?? [];
  },

  get: async (courseId: string): Promise<MyClassResult> => {
    try {
      const res = await api.get<{ data: MyClass | null }>(`/courses/${courseId}/my-class`);
      return { supported: true, myClass: res.data.data ?? null };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return { supported: false };
      throw error;
    }
  },
};
