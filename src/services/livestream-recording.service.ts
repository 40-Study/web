/**
 * Ghi hình buổi live (contract C3, backend PR #165): LiveKit Egress -> MP4 trên MinIO.
 * Shape lấy từ backend `internal/dto/live_game_dto.go` (RecordingActionResponse, RecordingItemResponse).
 */

import { api } from "@/lib/api-client";

type Envelope<T> = { message: string; data: T };

/** Trạng thái trả về khi bấm bắt đầu/dừng. `failed` chỉ có ở stop (Egress báo lỗi). */
export type RecordingActionStatus = "starting" | "active" | "stopping" | "completed" | "failed";

/** Trạng thái một bản ghi trong danh sách. */
export type RecordingStatus = "active" | "completed" | "failed";

export interface RecordingActionResult {
  recording_id: string;
  status: RecordingActionStatus;
}

export interface LivestreamRecording {
  id: string;
  status: RecordingStatus;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  /** Presigned MinIO hạn 1 giờ, chỉ có khi `completed`. */
  playback_url: string | null;
}

export const livestreamRecordingService = {
  /** POST /livestream/:id/recording/start — 409 RECORDING_ACTIVE, 503 RECORDING_UNAVAILABLE. */
  start: (sessionId: string) =>
    api
      .post<Envelope<RecordingActionResult>>(`/livestream/${sessionId}/recording/start`)
      .then((r) => r.data.data),

  /** POST /livestream/:id/recording/stop — 404 ERR_NOT_FOUND khi không có bản ghi đang mở. */
  stop: (sessionId: string) =>
    api
      .post<Envelope<RecordingActionResult>>(`/livestream/${sessionId}/recording/stop`)
      .then((r) => r.data.data),

  /**
   * GET /livestream/:id/recordings. Backend trả theo thứ tự ghi (started_at tăng dần) nhưng nơi dùng không dựa vào thứ tự:
   * danh sách xem lại tự sắp (sortRecordingsChronologically), nút ghi hình chọn bằng currentRecording.
   */
  list: (sessionId: string) =>
    api
      .get<Envelope<LivestreamRecording[] | null>>(`/livestream/${sessionId}/recordings`)
      .then((r) => r.data.data ?? []),
};
