import type { LivestreamRecording, RecordingActionStatus } from "@/services/livestream-recording.service";

/**
 * Trạng thái nút ghi hình trong phòng live (contract C3).
 *
 * Vì sao cần trạng thái cục bộ ngoài danh sách: backend gộp starting/active/stopping của bản ghi đang mở thành
 * `active` trong GET /recordings (repo chưa có webhook LiveKit). Sau khi dừng mà Egress còn đang chốt file
 * (`stopping`), danh sách vẫn báo `active`; không nhớ id vừa dừng thì nút lại hiện "Đang ghi" và GV bấm dừng lần hai.
 */
export type RecordingUiState = "idle" | "starting" | "active" | "stopping" | "failed";

export interface RecordingUiInput {
  /** Bản ghi hiện hành của phiên, chọn bằng `currentRecording` (không dựa vào thứ tự danh sách). */
  latest: LivestreamRecording | undefined;
  /** Request bắt đầu/dừng đang bay. */
  pending: "start" | "stop" | null;
  /** Bản ghi mà lần dừng gần nhất trả `stopping` (Egress chưa chốt xong file). */
  stoppingId: string | null;
  /** Kết quả của thao tác gần nhất trên bản ghi nào (để chỉ báo `failed` của chính lần này, không phải bản cũ). */
  lastAction: { recordingId: string; status: RecordingActionStatus } | null;
}

const startedMs = (r: LivestreamRecording) => {
  const ms = Date.parse(r.started_at ?? "");
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
};

/**
 * Bản ghi quyết định trạng thái nút: bản đang mở (`active`) nếu có, không thì bản bắt đầu muộn nhất. Không dựa vào thứ
 * tự GET /recordings: backend từng trả mới nhất trước, nay trả theo thứ tự ghi (cũ trước). Lấy phần tử đầu thì với buổi
 * nhiều đoạn sẽ ra đoạn CŨ đã xong trong khi đoạn sau còn đang ghi, nút hiện "Bắt đầu" và GV không dừng được.
 */
export function currentRecording(recordings: readonly LivestreamRecording[] | undefined): LivestreamRecording | undefined {
  if (!recordings?.length) return undefined;
  const pickLatest = (list: readonly LivestreamRecording[]) =>
    list.reduce<LivestreamRecording | undefined>((best, r) => (!best || startedMs(r) > startedMs(best) ? r : best), undefined);
  return pickLatest(recordings.filter((r) => r.status === "active")) ?? pickLatest(recordings);
}

export function deriveRecordingUiState({ latest, pending, stoppingId, lastAction }: RecordingUiInput): RecordingUiState {
  if (pending === "start") return "starting";
  if (pending === "stop") return "stopping";
  if (latest?.status === "active") return latest.id === stoppingId ? "stopping" : "active";
  if (lastAction?.status === "failed") return "failed";
  if (latest?.status === "failed" && latest.id === lastAction?.recordingId) return "failed";
  // Vừa bấm bắt đầu: danh sách có thể chưa kịp tải lại, tin vào kết quả start.
  if (lastAction && lastAction.recordingId !== latest?.id && (lastAction.status === "starting" || lastAction.status === "active")) {
    return "active";
  }
  return "idle";
}

/** Người điều khiển ghi hình (host/GV/admin) khi đang có bản ghi mở hoặc đang chốt file: poll dày để thấy lúc xong / lúc Egress chết. */
export const RECORDING_ACTIVE_POLL_MS = 5_000;
/**
 * Người xem thường chỉ cần biết có bản ghi mới: poll thưa và chỉ khi đang mở panel (review #156). Cả phòng 5 giây/lần
 * sẽ nhân số request theo sĩ số lớp, mà mỗi lần liệt kê backend còn đồng bộ với Egress.
 */
export const RECORDING_VIEWER_POLL_MS = 30_000;
/**
 * Khi không ghi: vẫn làm mới danh sách trước khi URL presigned (hạn 1 giờ) hết hạn, để nút xem lại không chết khi
 * người dùng để tab mở lâu. Lỗi phát video cũng gọi refetch ngay (xem RecordingList).
 */
export const RECORDING_IDLE_REFRESH_MS = 50 * 60 * 1000;

/**
 * Một bản đang lưu link ngoài về hệ thống được poll dày trong 10 phút đầu, sau đó thưa lại 60 giây: lần lưu thật có thể
 * kéo dài 15-120 phút (không nên 5 giây suốt thời gian đó), nhưng cũng không để tới nhịp nghỉ 50 phút mới thấy xong.
 */
export const RECORDING_PENDING_FAST_POLL_LIMIT_MS = 10 * 60 * 1000;
export const RECORDING_PENDING_SLOW_POLL_MS = 60_000;

/** Ghi nhận mốc bắt đầu `pending` của TỪNG bản ghi (bản mới bắt đầu vẫn được poll dày dù bản khác đã chờ lâu). */
export function trackPendingSince(
  recordings: LivestreamRecording[] | undefined,
  since: Map<string, number>,
  nowMs: number = Date.now()
): Map<string, number> {
  const pendingIds = new Set((recordings ?? []).filter((r) => r.import_status === "pending").map((r) => r.id));
  for (const id of since.keys()) if (!pendingIds.has(id)) since.delete(id);
  for (const id of pendingIds) if (!since.has(id)) since.set(id, nowMs);
  return since;
}

export function recordingPollInterval(
  recordings: LivestreamRecording[] | undefined,
  stoppingId: string | null,
  activePollMs: number = RECORDING_ACTIVE_POLL_MS,
  /** Mốc bắt đầu `pending` theo id bản ghi (trackPendingSince); bản không có mốc coi như vừa bắt đầu. */
  pendingSinceById: ReadonlyMap<string, number> = new Map(),
  nowMs: number = Date.now()
): number {
  if (stoppingId || recordings?.some((r) => r.status === "active")) return activePollMs;
  const pending = recordings?.filter((r) => r.import_status === "pending") ?? [];
  if (pending.length === 0) return RECORDING_IDLE_REFRESH_MS;
  const anyFresh = pending.some((r) => nowMs - (pendingSinceById.get(r.id) ?? nowMs) < RECORDING_PENDING_FAST_POLL_LIMIT_MS);
  return anyFresh ? activePollMs : Math.max(activePollMs, RECORDING_PENDING_SLOW_POLL_MS);
}

/** Vai hệ thống backend cho ghi hình ngoài host: GV lớp / instructor khoá (TEACHER) và quản trị (SYSTEM_ADMIN). */
const RECORDING_MANAGER_ROLES = new Set(["TEACHER", "SYSTEM_ADMIN"]);

/**
 * Có hiện nút ghi hình không. Backend (ManageableSession) cho host, GV của lớp, instructor của khoá và admin; trong phòng
 * web không có dữ liệu lớp/khoá của phiên nên nới cho mọi TEACHER/SYSTEM_ADMIN, còn 403 NOT_SESSION_HOST được báo bằng
 * câu riêng. Học viên/phụ huynh không thấy nút.
 */
export function canManageLiveRecording(isHost: boolean, systemRole: string | null | undefined): boolean {
  return isHost || (!!systemRole && RECORDING_MANAGER_ROLES.has(systemRole.toUpperCase()));
}
