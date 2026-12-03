import { ConnectionState } from "livekit-client";

/**
 * Quy tắc bố cục phòng học trực tuyến — hàm thuần để test được mà không cần LiveKit/DOM.
 * Phần hiển thị (video-stage, room-header, participant-card...) chỉ áp kết quả của các hàm này.
 */

export type StageMode = "empty" | "single" | "grid" | "screen";
export type AvatarSize = "lg" | "md" | "sm";

export interface StageLayoutInput {
  /** Số ô người tham gia (có hoặc không có camera). */
  participantCount: number;
  hasScreenShare: boolean;
  isMobile: boolean;
}

export interface StageLayout {
  mode: StageMode;
  columns: number;
  /** lg = 80px (thẻ một người), md = 64px (lưới), sm = 40px (dải người tham gia gọn). */
  avatarSize: AvatarSize;
  /** Nhiều người tới mức lưới phải cuộn dọc thay vì co ô nhỏ hơn. */
  scrolls: boolean;
}

/** Số cột lưới theo số người; màn hẹp chỉ chia tối đa 2 cột để ô còn đủ lớn nhìn rõ mặt. */
export function resolveGridColumns(count: number, isMobile: boolean): number {
  if (count <= 1) return 1;
  if (isMobile) return count === 2 ? 1 : 2;
  if (count <= 4) return 2;
  if (count <= 9) return 3;
  return 4;
}

export function resolveStageLayout({ participantCount, hasScreenShare, isMobile }: StageLayoutInput): StageLayout {
  if (hasScreenShare) {
    return { mode: "screen", columns: 1, avatarSize: "sm", scrolls: true };
  }
  if (participantCount <= 0) {
    return { mode: "empty", columns: 1, avatarSize: "lg", scrolls: false };
  }
  if (participantCount === 1) {
    return { mode: "single", columns: 1, avatarSize: "lg", scrolls: false };
  }
  return {
    mode: "grid",
    columns: resolveGridColumns(participantCount, isMobile),
    avatarSize: participantCount <= 4 && !isMobile ? "lg" : "md",
    scrolls: isMobile ? participantCount > 4 : participantCount > 12,
  };
}

export interface ConnectionDescription {
  label: string;
  tone: "ok" | "warn" | "bad" | "pending";
}

export function describeConnectionState(state: ConnectionState): ConnectionDescription {
  switch (state) {
    case ConnectionState.Connected:
      return { label: "Đã kết nối", tone: "ok" };
    case ConnectionState.Connecting:
      return { label: "Đang kết nối...", tone: "pending" };
    case ConnectionState.Reconnecting:
    case ConnectionState.SignalReconnecting:
      return { label: "Mất kết nối, đang kết nối lại...", tone: "warn" };
    default:
      return { label: "Đã ngắt kết nối", tone: "bad" };
  }
}

/** 754000ms -> "12:34"; từ 1 giờ trở lên -> "1:02:03". Giá trị âm hoặc không hợp lệ coi là 0. */
export function formatElapsed(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Mốc bắt đầu tính giờ: giờ bắt đầu thật của buổi nếu hợp lệ, không thì lúc vào phòng. */
export function resolveElapsedAnchor(startedAt: string | undefined, joinedAt: number): number {
  const parsed = startedAt ? Date.parse(startedAt) : NaN;
  return Number.isFinite(parsed) && parsed <= Date.now() ? parsed : joinedAt;
}

export interface WaitingStateInput {
  isHost: boolean;
  hostInRoom: boolean;
  remoteCount: number;
  hasScreenShare: boolean;
}

export interface WaitingState {
  title: string;
  detail: string;
}

/**
 * Thông báo trung thực khi chưa có gì để xem: học sinh vào trước giáo viên, hoặc giáo viên đang một mình.
 * Có chia sẻ màn hình hoặc đã có giáo viên thì không cần thông báo.
 */
export function resolveWaitingState({ isHost, hostInRoom, remoteCount, hasScreenShare }: WaitingStateInput): WaitingState | null {
  if (hasScreenShare) return null;
  if (isHost) {
    return remoteCount === 0
      ? { title: "Chưa có học sinh nào trong phòng", detail: "Học sinh sẽ hiện ở đây ngay khi họ vào buổi học." }
      : null;
  }
  if (!hostInRoom) {
    return {
      title: "Đang chờ giáo viên vào phòng",
      detail: "Bạn đã kết nối. Hình ảnh và nội dung buổi học sẽ hiện ở đây khi giáo viên bắt đầu.",
    };
  }
  return null;
}

/** Màu nền avatar cố định theo identity để cùng một người luôn cùng màu ở mọi nơi. */
const AVATAR_COLOR_CLASSES = [
  "bg-indigo-500",
  "bg-pink-600",
  "bg-teal-600",
  "bg-amber-600",
  "bg-violet-500",
  "bg-red-600",
  "bg-cyan-600",
] as const;

export function avatarColorClass(identity: string): string {
  let hash = 0;
  for (let i = 0; i < identity.length; i++) hash = identity.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLOR_CLASSES[Math.abs(hash) % AVATAR_COLOR_CLASSES.length];
}

export type ParticipantRole = "teacher" | "student";

export interface ParticipantDisplay {
  name: string;
  role: ParticipantRole;
  roleLabel: string;
}

export function resolveParticipantDisplay(input: {
  name?: string;
  identity?: string;
  hostId?: string;
  isLocal?: boolean;
}): ParticipantDisplay {
  const base = input.name?.trim() || input.identity || "Người tham gia";
  const role: ParticipantRole = input.hostId && input.identity === input.hostId ? "teacher" : "student";
  return {
    name: input.isLocal ? `${base} (Bạn)` : base,
    role,
    roleLabel: role === "teacher" ? "Giáo viên" : "Học sinh",
  };
}
