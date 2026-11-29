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
  /** Phần tử đầu của GET /recordings (mới nhất trước). */
  latest: LivestreamRecording | undefined;
  /** Request bắt đầu/dừng đang bay. */
  pending: "start" | "stop" | null;
  /** Bản ghi mà lần dừng gần nhất trả `stopping` (Egress chưa chốt xong file). */
  stoppingId: string | null;
  /** Kết quả của thao tác gần nhất trên bản ghi nào (để chỉ báo `failed` của chính lần này, không phải bản cũ). */
  lastAction: { recordingId: string; status: RecordingActionStatus } | null;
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

export function recordingPollInterval(
  recordings: LivestreamRecording[] | undefined,
  stoppingId: string | null,
  activePollMs: number = RECORDING_ACTIVE_POLL_MS
): number {
  const hasOpen = recordings?.some((r) => r.status === "active") ?? false;
  return hasOpen || stoppingId ? activePollMs : RECORDING_IDLE_REFRESH_MS;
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
