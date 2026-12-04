"use client";

import { useConnectionState, useDataChannel, useTrackToggle } from "@livekit/components-react";
import { ConnectionState, Track } from "livekit-client";
import { Hand, Loader2, LogOut, Mic, MicOff, MonitorUp, Users, Video, VideoOff } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HostLeaveDialog } from "./host-leave-dialog";
import { LIVE_MODERATION_TOPIC, isServerMicMutedNotice } from "./live-moderation-context";
import { useRoomScreenShare } from "./use-room-screen-share";

const MEDIA_ERROR_VISIBLE_MS = 8000;
export const MIC_MUTED_BY_TEACHER_NOTICE = "Giáo viên đã tắt mic của bạn. Bấm Mic để bật lại khi cần phát biểu.";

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

/**
 * Mic/camera (giáo viên và học sinh): nhãn nói rõ đang bật hay tắt, nút đổi màu khi tắt.
 * Nút khoá kèm vòng xoay cho tới khi phòng thật sự kết nối: bấm trước đó thì LiveKit chưa có phiên để phát, và thư viện
 * nuốt lỗi nên người dùng thấy "bấm mà không có gì xảy ra". Lỗi bật thiết bị (bị chặn quyền, không có thiết bị) được báo
 * ra thay vì im lặng.
 */
function MediaToggle({
  source,
  onError,
  onSuccess,
}: {
  source: Track.Source.Microphone | Track.Source.Camera;
  onError: (message: string) => void;
  onSuccess: () => void;
}) {
  const isMic = source === Track.Source.Microphone;
  const device = isMic ? "micro" : "camera";
  const connected = useConnectionState() === ConnectionState.Connected;
  const { enabled, pending, toggle } = useTrackToggle({
    source,
    onDeviceError: (error) => onError(`Không bật được ${device}: ${error.message || "thiết bị bị chặn hoặc không có"}.`),
  });
  const name = isMic ? "Mic" : "Cam";
  const Icon = isMic ? (enabled ? Mic : MicOff) : enabled ? Video : VideoOff;
  const busy = !connected || pending;
  return (
    <ActionButton
      label={connected ? `${name} ${enabled ? "bật" : "tắt"}` : `${name} …`}
      title={connected ? `${enabled ? "Tắt" : "Bật"} ${device}` : `Đang kết nối phòng, chưa dùng được ${device}`}
      icon={busy ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}
      pressed={enabled}
      tone={enabled ? undefined : "off"}
      disabled={busy}
      // Thư viện trả `undefined` khi lỗi thiết bị đã báo qua onDeviceError; có kết quả nghĩa là bật/tắt thành công.
      onClick={() => void Promise.resolve(toggle()).then((result) => { if (result !== undefined) onSuccess(); }, () => undefined)}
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
  /** Chỉ host: kết thúc buổi cho cả phòng. Có thì "Rời phòng" của host mở hộp chọn kết thúc / chỉ rời. */
  onEndSession?: () => Promise<void>;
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
  onEndSession,
}: RoomActionBarProps) {
  const [hostLeaveOpen, setHostLeaveOpen] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  // Thông báo lỗi thiết bị tự tắt sau một lúc (hoặc ngay khi bật/tắt thành công) để không nằm lại mãi.
  useEffect(() => {
    if (!mediaError) return;
    const timer = setTimeout(() => setMediaError(null), MEDIA_ERROR_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [mediaError]);
  // Giáo viên tắt mic mình: server gửi riêng gói "mic_muted" (không có người gửi) — báo cho người dùng biết vì sao mic tắt.
  useDataChannel(LIVE_MODERATION_TOPIC, (msg) => {
    if (isServerMicMutedNotice(msg.payload, msg.from)) setMediaError(MIC_MUTED_BY_TEACHER_NOTICE);
  });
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
  // Host có thể kết thúc buổi: hỏi trước. Học viên (kể cả khi chưa có host trong phòng) rời một chạm như cũ.
  const handleLeave = () => {
    if (isHost && onEndSession) setHostLeaveOpen(true);
    else if (canActDirectly) onDirectLeave?.();
    else onLeave?.();
  };

  return (
    <>
      {(shareError || mediaError) && (
        <div className="rl-notice" role="alert">
          {shareError ?? mediaError}
        </div>
      )}
      <div className="rl-actions" role="toolbar" aria-label="Điều khiển buổi học" data-testid="room-action-bar">
        {/*
          Quyết định 05/12 (thay quyết định cũ ở PR #18): học sinh TỰ bật/tắt mic và camera — backend cấp token học sinh
          CanPublish=true giới hạn nguồn microphone + camera. Chia sẻ MÀN HÌNH của học sinh vẫn phải xin giáo viên duyệt.
          Giáo viên tắt được mic từng học sinh từ danh sách người tham gia; học sinh tự bật lại được.
        */}
        <MediaToggle source={Track.Source.Microphone} onError={setMediaError} onSuccess={() => setMediaError(null)} />
        <MediaToggle source={Track.Source.Camera} onError={setMediaError} onSuccess={() => setMediaError(null)} />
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
      {isHost && onEndSession && (
        <HostLeaveDialog
          open={hostLeaveOpen}
          onOpenChange={setHostLeaveOpen}
          onEndSession={onEndSession}
          onLeaveOnly={() => onDirectLeave?.()}
          onEnded={() => onDirectLeave?.()}
        />
      )}
    </>
  );
}
