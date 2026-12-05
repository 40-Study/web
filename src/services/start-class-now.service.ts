/**
 * "Dạy ngay": giảng viên mở phòng học trực tiếp cho một lớp ngay lúc này.
 * Backend tạo BUỔI HỌC THẬT bắt đầu từ bây giờ (có trên lịch, điểm danh, thông báo như mọi buổi) và mở phòng ngay.
 * Bấm lặp khi buổi đang diễn ra trả lại chính buổi đó, không báo lỗi.
 */

import { api } from "@/lib/api-client";

export interface StartClassNowDTO {
  /** 30..240 phút. */
  duration_minutes: number;
  topic?: string;
  /**
   * "Thử mở lại": `session_id` trong body lỗi 503 ERR_ROOM_NOT_OPEN. Có thì backend chỉ mở lại phòng của đúng buổi đó, không
   * tạo buổi mới (buổi không còn diễn ra thì 409 ERR_START_NOW_SESSION_GONE).
   */
  session_id?: string;
}

export interface StartClassNowResult {
  session_id: string;
  class_id?: string;
  /** Mã phòng: route `/rooms/:roomName` của web nhận mã livestream. */
  livestream_id: string;
  room_name?: string;
  /** "/rooms/<livestream_id>": đường vào phòng. */
  join_url?: string;
  date?: string;
  start_time?: string;
  end_time?: string;
  /** true: lớp đang có buổi diễn ra nên backend trả lại buổi đó thay vì tạo mới. */
  already_running?: boolean;
}

type R<T> = { message: string; data: T };

export const startClassNowService = {
  /** POST /classes/:classId/sessions/start-now */
  start: (classId: string, data: StartClassNowDTO) =>
    api
      .post<R<StartClassNowResult>>(`/classes/${classId}/sessions/start-now`, data)
      .then((r) => r.data.data),
};
