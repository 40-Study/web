import { api } from "@/lib/api-client";
import type { LiveSession } from "@/services/live-session.service";

/** Đúng các trường endpoint phụ huynh trả (không có host_id, room_name... như GET /livestream). */
export type ChildLiveSession = Pick<
  LiveSession,
  "id" | "title" | "class_id" | "status" | "scheduled_at" | "scheduled_end_at" | "started_at" | "ended_at"
> & {
  class_name?: string;
  /** true khi buổi có ít nhất một bản ghi đã lưu xong. */
  has_recording?: boolean;
};

/**
 * Phụ huynh xem lại buổi live của con: `GET /parent/children/:childId/live-sessions` (cần liên kết phụ huynh đang
 * hiệu lực; chỉ buổi thuộc lớp con đang học). Cùng envelope phân trang với `GET /livestream`. Bản ghi của từng buổi
 * vẫn lấy qua `GET /livestream/:id/recordings` (backend cho phép phụ huynh có liên kết, chỉ đọc).
 */
export const parentChildLiveSessionsService = {
  listEnded: (childId: string, page: number, pageSize: number): Promise<{ sessions: ChildLiveSession[]; total: number }> =>
    api
      .get<{ data: ChildLiveSession[]; total: number; page: number; page_size: number }>(
        `/parent/children/${encodeURIComponent(childId)}/live-sessions`,
        { params: { status: "ended", page, page_size: pageSize } }
      )
      .then((r) => ({ sessions: r.data.data ?? [], total: r.data.total ?? 0 })),
};
