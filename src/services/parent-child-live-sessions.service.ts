import { api } from "@/lib/api-client";
import type { LiveSession } from "@/services/live-session.service";
import type { LiveSessionPage } from "@/hooks/queries/use-paged-live-sessions";

/** Buổi live của con kèm cờ có bản ghi và tên lớp (backend có thể chưa trả, nên tuỳ chọn). */
export type ChildLiveSession = LiveSession & { has_recording?: boolean; class_name?: string };

/**
 * Phụ huynh xem lại buổi live của con: `GET /parent/children/:childId/live-sessions` (cần liên kết phụ huynh đang
 * hiệu lực; chỉ buổi thuộc lớp con đang học). Cùng envelope phân trang với `GET /livestream`. Bản ghi của từng buổi
 * vẫn lấy qua `GET /livestream/:id/recordings` (backend cho phép phụ huynh có liên kết, chỉ đọc).
 */
export const parentChildLiveSessionsService = {
  listEnded: (childId: string, page: number, pageSize: number): Promise<LiveSessionPage> =>
    api
      .get<{ data: ChildLiveSession[]; total: number; page: number; page_size: number }>(
        `/parent/children/${encodeURIComponent(childId)}/live-sessions`,
        { params: { status: "ended", page, page_size: pageSize } }
      )
      .then((r) => ({ sessions: r.data.data ?? [], total: r.data.total ?? 0 })),
};
