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

/** `hosted`: file nằm trên MinIO của hệ thống; `external`: link ngoài GV dán vào (chưa lưu về). */
export type RecordingSource = "hosted" | "external";
/** Trạng thái lưu một bản ghi link ngoài về hệ thống. */
export type RecordingImportStatus = "none" | "pending" | "done" | "failed";

export interface LivestreamRecording {
  id: string;
  status: RecordingStatus;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  /**
   * Đường phát: backend chọn file đã lưu trước (presigned MinIO hạn 1 giờ), không có thì link ngoài gốc. Chỉ có khi
   * `completed`.
   */
  playback_url: string | null;
  /**
   * `hosted` khi có file trên MinIO (kể cả link ngoài đã lưu về xong), `external` khi chỉ có link ngoài (playback_url
   * chính là link đó, phát thẳng). Backend cũ chưa trả: coi như `hosted`. Đọc qua `recordingSource`.
   */
  source?: RecordingSource;
  /** Backend cũ chưa trả: coi như `none`. */
  import_status?: RecordingImportStatus;
  /**
   * Lý do lưu về thất bại, câu tiếng Việt ngắn đã lọc ở backend. Chỉ trả cho người quản lý phiên (host, GV lớp,
   * instructor, admin) và khi `import_status` = `failed`; người xem thường không có.
   */
  import_error?: string | null;
  /** Số phần GV nhập khi thêm từ link; null khi không nhập (xếp theo giờ bắt đầu). */
  part?: number | null;
}

/** Kết quả POST .../import: `pending` khi vừa bắt đầu hoặc đang chạy (202), `done` khi đã có file (200). */
export interface RecordingImportResult {
  recording_id: string;
  import_status: RecordingImportStatus;
}

/**
 * Nguồn phát hiện tại, tin theo backend (lưu về xong thì backend tự trả `hosted`; nếu ký URL file lỗi nó quay về link
 * ngoài và trả `external`). Backend cũ không có trường này: coi như `hosted`.
 */
export function recordingSource(rec: Pick<LivestreamRecording, "source">): RecordingSource {
  return rec.source ?? "hosted";
}

/**
 * Bản ghi xoá được bằng DELETE: bản thêm từ link ngoài, kể cả đã lưu về hệ thống (backend xét `source_url`). GET không trả
 * `source_url`, nhưng chỉ bản có link ngoài mới lưu về được, nên `import_status: done` cũng là bản thêm từ link. Bản ghi
 * hình trong phòng (Egress) có `source: hosted` + `import_status: none` nên không xoá được. Đang lưu thì backend từ chối.
 */
export function isDeletableExternalRecording(rec: Pick<LivestreamRecording, "source" | "import_status">): boolean {
  if (rec.import_status === "pending") return false;
  return recordingSource(rec) === "external" || rec.import_status === "done";
}

/**
 * Body thêm bản ghi từ link ngoài: `url` https của host được phép; `duration_seconds` 0..86400; `part` 1..100 (bỏ trống
 * để xếp theo thời gian).
 */
export interface AddExternalRecordingInput {
  url: string;
  duration_seconds?: number;
  part?: number;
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
   * danh sách xem lại tự sắp (sortRecordingParts), nút ghi hình chọn bằng currentRecording.
   */
  list: (sessionId: string) => livestreamRecordingService.listWithMeta(sessionId).then((r) => r.recordings),

  /**
   * Như `list`, kèm `can_manage` ở cấp ngoài của body (người gọi quản lý được phiên: host, GV lớp, instructor, admin)
   * và `recording_available` (chỉ trả cho người quản lý phiên: máy chủ có ghi hình trong phòng, tức LiveKit Egress, hay
   * không). Backend cũ không trả các trường này: giá trị là undefined để nơi dùng tự rơi về hành vi cũ.
   */
  listWithMeta: (
    sessionId: string
  ): Promise<{ recordings: LivestreamRecording[]; canManage?: boolean; recordingAvailable?: boolean }> =>
    api
      .get<Envelope<LivestreamRecording[] | null> & { can_manage?: boolean; recording_available?: boolean }>(
        `/livestream/${sessionId}/recordings`
      )
      .then((r) => ({
        recordings: r.data.data ?? [],
        canManage: typeof r.data.can_manage === "boolean" ? r.data.can_manage : undefined,
        recordingAvailable: typeof r.data.recording_available === "boolean" ? r.data.recording_available : undefined,
      })),

  /**
   * POST /livestream/:id/recordings/external -> 201 bản ghi (như phần tử GET recordings). 400 RECORDING_URL_INVALID (link
   * sai/host không được phép), 400 ERR_VALIDATION (thời lượng/số phần), 409 LIVESTREAM_STATE_CONFLICT (buổi chưa kết thúc).
   */
  addExternal: (sessionId: string, input: AddExternalRecordingInput) =>
    api
      .post<Envelope<LivestreamRecording>>(`/livestream/${sessionId}/recordings/external`, input)
      .then((r) => r.data.data),

  /**
   * POST /livestream/:id/recordings/:recId/import — lưu link ngoài về hệ thống ở nền (poll danh sách để thấy xong/lỗi).
   * 409 RECORDING_NO_SOURCE, 400 RECORDING_URL_INVALID, 503 RECORDING_UNAVAILABLE.
   */
  importExternal: (sessionId: string, recordingId: string) =>
    api
      .post<Envelope<RecordingImportResult>>(`/livestream/${sessionId}/recordings/${recordingId}/import`)
      .then((r) => r.data.data),

  /**
   * DELETE /livestream/:id/recordings/:recId — xoá một bản ghi thêm từ link (kể cả đã lưu về; tệp đã lưu cũng bị xoá).
   * 409 RECORDING_IMPORT_PENDING (đang lưu), 409 RECORDING_NOT_EXTERNAL (bản ghi hình trong phòng), 409 lớp đã lưu trữ, 404.
   */
  deleteExternal: (sessionId: string, recordingId: string) =>
    api
      .delete<Envelope<{ recording_id: string }>>(`/livestream/${sessionId}/recordings/${recordingId}`)
      .then((r) => r.data.data),
};
