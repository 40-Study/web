"use client";

import { useTrackToggle } from "@livekit/components-react";
import { Track } from "livekit-client";
import { Hand, LogOut, Mic, MicOff, MonitorUp, Users, Video, VideoOff } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRoomScreenShare } from "./use-room-screen-share";

interface ActionButtonProps {
  label: string;
  /** Tên đầy đủ cho trình đọc màn hình và tooltip; mặc định dùng nhãn hiển thị. */
  title?: string;
  icon: ReactNode;
  pressed?: boolean;
  tone?: "off" | "warn" | "danger";
  disabled?: boolean;
  badge?: number;
  onClick?: () => void;
}

function ActionButton({ label, title, icon, pressed, tone, disabled, badge, onClick }: ActionButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      className="rl-act h-auto"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={title ?? label}
      aria-pressed={pressed}
      data-tone={tone}
    >
      {icon}
      <span className="rl-act__label">{label}</span>
      {badge !== undefined && <Badge variant="destructive" className="rl-badge">{badge}</Badge>}
    </Button>
  );
}

/** Mic/camera (chỉ giáo viên): nhãn nói rõ đang bật hay tắt, nút đổi màu khi tắt. */
function MediaToggle({ source }: { source: Track.Source.Microphone | Track.Source.Camera }) {
  const { enabled, pending, toggle } = useTrackToggle({ source });
  const isMic = source === Track.Source.Microphone;
  const name = isMic ? "Mic" : "Cam";
  const Icon = isMic ? (enabled ? Mic : MicOff) : enabled ? Video : VideoOff;
  return (
    <ActionButton
      label={`${name} ${enabled ? "bật" : "tắt"}`}
      title={`${enabled ? "Tắt" : "Bật"} ${isMic ? "micro" : "camera"}`}
      icon={<Icon size={20} aria-hidden="true" />}
      pressed={enabled}
      tone={enabled ? undefined : "off"}
      disabled={pending}
      onClick={() => toggle()}
    />
  );
}

export interface RoomActionBarProps {
  onParticipantsClick?: () => void;
  showParticipants?: boolean;
  isHost?: boolean;
  hostId?: string;
  handRaised?: boolean;
  onToggleHand?: () => void;
  onLeave?: () => void;
  onRequestShare?: () => void;
  pendingShareRequest?: boolean;
  shareApproved?: boolean;
  onShareStarted?: () => void;
  pendingLeaveRequest?: boolean;
  onDirectLeave?: () => void;
  onDirectShare?: () => void;
}

export function RoomActionBar({
  onParticipantsClick,
  showParticipants,
  isHost,
  hostId,
  handRaised,
  onToggleHand,
  onLeave,
  onRequestShare,
  pendingShareRequest,
  shareApproved,
  onShareStarted,
  pendingLeaveRequest,
  onDirectLeave,
  onDirectShare,
}: RoomActionBarProps) {
  const { isScreenSharing, shareError, hostInRoom, participantCount, handleScreenShareClick } = useRoomScreenShare({
    isHost,
    hostId,
    shareApproved,
    onShareStarted,
    onRequestShare,
    onDirectShare,
  });
  const canActDirectly = isHost || !hostInRoom;

  const shareTitle = pendingShareRequest
    ? "Đang chờ giáo viên cho phép..."
    : isScreenSharing
      ? "Dừng chia sẻ màn hình"
      : canActDirectly
        ? "Chia sẻ màn hình"
        : "Xin chia sẻ màn hình";
  const shareLabel = pendingShareRequest ? "Đang chờ" : isScreenSharing ? "Dừng chia sẻ" : canActDirectly ? "Chia sẻ" : "Xin chia sẻ";

  const leaveTitle = pendingLeaveRequest ? "Đang chờ giáo viên cho phép..." : canActDirectly ? "Rời phòng" : "Xin rời phòng";
  const leaveLabel = pendingLeaveRequest ? "Đang chờ" : canActDirectly ? "Rời phòng" : "Xin rời";

  // Học sinh không dùng nút Rời phòng như giáo viên: có host trong phòng thì phải xin phép.
  const handleLeave = () => (canActDirectly ? onDirectLeave?.() : onLeave?.());

  return (
    <>
      {shareError && (
        <div className="rl-notice" role="alert">
          {shareError}
        </div>
      )}
      <div className="rl-actions" role="toolbar" aria-label="Điều khiển buổi học" data-testid="room-action-bar">
        {/*
          PR #18: học sinh KHÔNG được bật cam/mic (quyết định đã chốt với user) — chỉ được chia sẻ MÀN HÌNH sau khi host
          duyệt. `isHost` lấy từ vai trò server-verify (so `currentUserId` với `hostId`, cả hai đến từ response REST),
          không suy từ tín hiệu data-channel có thể bị giả mạo. Ẩn hẳn thay vì chỉ disable — học sinh baseline
          CanPublish=false ở backend nên nút bật cũng sẽ luôn thất bại, hiện nút chỉ gây nhầm lẫn.
        */}
        {isHost && (
          <>
            <MediaToggle source={Track.Source.Microphone} />
            <MediaToggle source={Track.Source.Camera} />
          </>
        )}
        <ActionButton
          label={shareLabel}
          title={shareTitle}
          icon={<MonitorUp size={20} aria-hidden="true" />}
          pressed={isScreenSharing}
          tone={pendingShareRequest ? "warn" : undefined}
          disabled={pendingShareRequest}
          onClick={handleScreenShareClick}
        />
        <span className="rl-actions__sep" aria-hidden="true" />
        <ActionButton
          label={handRaised ? "Hạ tay" : "Giơ tay"}
          icon={<Hand size={20} aria-hidden="true" />}
          pressed={!!handRaised}
          tone={handRaised ? "warn" : undefined}
          onClick={onToggleHand}
        />
        <ActionButton
          label="Mọi người"
          title={`Người tham gia (${participantCount})`}
          icon={<Users size={20} aria-hidden="true" />}
          pressed={!!showParticipants}
          badge={participantCount}
          onClick={onParticipantsClick}
        />
        <span className="rl-actions__sep" aria-hidden="true" />
        <ActionButton
          label={leaveLabel}
          title={leaveTitle}
          icon={<LogOut size={20} aria-hidden="true" />}
          tone={pendingLeaveRequest ? "warn" : "danger"}
          disabled={pendingLeaveRequest}
          onClick={handleLeave}
        />
      </div>
    </>
  );
}
