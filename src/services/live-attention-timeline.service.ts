/**
 * Biểu đồ nhịp lớp của buổi live (backend `GET /livestream/:id/attention-timeline`): số học viên theo trạng thái ở từng ô
 * 30 giây. Chỉ người quản trị phiên đọc được; không có id hay số liệu từng người.
 */
import { api } from "@/lib/api-client";

export interface AttentionTimelineBin {
  bin_start_sec: number;
  /** Số học viên có dữ liệu ở ô này; focused + drifting + distracted = learners. */
  learners: number;
  focused: number;
  drifting: number;
  distracted: number;
}

export interface AttentionTimeline {
  bin_seconds: number;
  bins: AttentionTimelineBin[];
}

export const liveAttentionTimelineService = {
  get: (sessionId: string, signal?: AbortSignal) =>
    api
      .get<{ data: AttentionTimeline | null }>(`/livestream/${sessionId}/attention-timeline`, { signal })
      .then((r) => r.data.data ?? { bin_seconds: 30, bins: [] }),
};
