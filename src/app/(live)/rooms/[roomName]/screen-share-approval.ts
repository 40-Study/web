import { Track } from "livekit-client";

/**
 * Mã nguồn publish theo giao thức LiveKit (`livekit.TrackSource`): `ParticipantPermission.canPublishSources` là danh sách các
 * mã này. Khai báo cục bộ để không phụ thuộc gói protocol.
 */
const TRACK_SOURCE_CODE = {
  [Track.Source.Camera]: 1,
  [Track.Source.Microphone]: 2,
  [Track.Source.ScreenShare]: 3,
  [Track.Source.ScreenShareAudio]: 4,
} as const;

interface PermissionLike {
  canPublish?: boolean;
  canPublishSources?: readonly number[];
}

/**
 * Quyền hiện tại có cho publish nguồn `source` không, đúng cách LiveKit hiểu: không có quyền publish thì không nguồn nào; có quyền
 * mà danh sách nguồn rỗng thì mọi nguồn; còn lại chỉ các nguồn trong danh sách. Chưa biết quyền (chưa kết nối) thì coi là chưa.
 *
 * Cần xét theo NGUỒN chứ không chỉ `canPublish`: học sinh được tự bật micro/camera nên `canPublish` đã true từ lúc vào phòng,
 * trong khi quyền chia sẻ màn hình chỉ có sau khi giáo viên duyệt.
 */
export function canPublishSource(permissions: PermissionLike | undefined, source: Track.Source): boolean {
  if (!permissions?.canPublish) return false;
  const sources = permissions.canPublishSources ?? [];
  if (sources.length === 0) return true;
  const code = TRACK_SOURCE_CODE[source as keyof typeof TRACK_SOURCE_CODE];
  return code !== undefined && sources.includes(code);
}

/**
 * Phản hồi duyệt/từ chối chia sẻ màn hình có dành cho CHÍNH MÌNH không. Giáo viên gửi kèm `targetIdentity` (user id của học sinh
 * xin chia sẻ) nên khớp theo danh tính: hai học sinh trùng tên hiển thị không nhận nhầm phản hồi của nhau. Gói từ client cũ chưa
 * có `targetIdentity` thì mới khớp theo tên như trước.
 */
export function isShareResponseForMe(
  event: { targetIdentity?: unknown; name?: unknown },
  me: { id?: string | null; name?: string | null }
): boolean {
  if (typeof event.targetIdentity === "string" && event.targetIdentity) return !!me.id && event.targetIdentity === me.id;
  return !!me.name && event.name === me.name;
}

/**
 * Gói data channel có phải do người điều hành phòng gửi không: host (so `hostId` với danh tính LiveKit thật) hoặc người có
 * thuộc tính `manager` trong token (đồng giảng viên, trợ giảng). `senderIdentity` và `senderIsManager` do VideoTab gắn từ
 * `participant` của LiveKit chứ không lấy từ payload tự khai, nên client khác không giả mạo được.
 */
export function isFromRoomManager(
  event: { senderIdentity?: unknown; senderIsManager?: unknown },
  hostId?: string | null
): boolean {
  if (event.senderIsManager === true) return true;
  return !!hostId && typeof event.senderIdentity === "string" && event.senderIdentity === hostId;
}
