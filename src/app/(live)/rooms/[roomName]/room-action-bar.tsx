"use client";

import { useConnectionState, useTrackToggle } from "@livekit/components-react";
import { ConnectionState, Track } from "livekit-client";
import { Hand, Loader2, Lock, LogOut, Mic, MicOff, MonitorOff, MonitorUp, Unlock, Users, Video, VideoOff } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HostLeaveDialog } from "./host-leave-dialog";
import { STUDENT_SHARE_DISABLED_MESSAGE, useRoomScreenShare } from "./use-room-screen-share";
import { useStudentScreenShareSetting } from "./use-student-screen-share-setting";

const MEDIA_ERROR_VISIBLE_MS = 8000;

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
 * Mic/camera cho mọi thành viên: nhãn nói rõ đang bật hay tắt, nút đổi màu khi tắt.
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
  /** Người điều hành phòng (host, đồng giảng viên, trợ giảng): có nút khoá/mở bảng ngay trên thanh này. */
  canManage?: boolean;
  /** Bảng đang khoá quyền vẽ của học sinh (trạng thái server). */
  whiteboardLocked?: boolean;
  /** Khoá (true) hoặc mở (false) bảng; thiếu thì không hiện nút. */
  onToggleWhiteboardLock?: (locked: boolean) => void;
  hostId?: string;
  /** Mã buổi: để người điều hành bật/tắt chia sẻ màn hình của học viên (REST). */
  sessionId?: string;
  handRaised?: boolean;
  /** Vị trí trong hàng chờ giơ tay; hiện trên tooltip nút "Hạ tay". */
  handPosition?: number | null;
  onToggleHand?: () => void;
  onLeave?: () => void;
  onRequestShare?: () => void;
  pendingShareRequest?: boolean;
  shareApproved?: boolean;
  onShareStarted?: () => void;
  pendingLeaveRequest?: boolean;
  onDirectLeave?: () => void;
  /** Học sinh huỷ yêu cầu chia sẻ đang chờ (bấm huỷ, hết thời gian chờ hoặc giáo viên rời phòng). */
  onCancelShareRequest?: () => void;
  /** Chỉ host: kết thúc buổi cho cả phòng. Có thì "Rời phòng" của host mở hộp chọn kết thúc / chỉ rời. */
  onEndSession?: () => Promise<void>;
}

export function RoomActionBar({
  onParticipantsClick,
  showParticipants,
  isHost,
  canManage,
  whiteboardLocked,
  onToggleWhiteboardLock,
  hostId,
  sessionId,
  handRaised,
  handPosition,
  onToggleHand,
  onLeave,
  onRequestShare,
  pendingShareRequest,
  shareApproved,
  onShareStarted,
  pendingLeaveRequest,
  onDirectLeave,
  onCancelShareRequest,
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
  const studentShare = useStudentScreenShareSetting(sessionId);
  const { isScreenSharing, shareError, studentShareBlocked, hostInRoom, participantCount, handleScreenShareClick } = useRoomScreenShare({
    isHost,
    canManage,
    hostId,
    shareApproved,
    studentShareEnabled: studentShare.enabled,
    onShareStarted,
    onRequestShare,
    pendingShareRequest,
    onCancelShareRequest,
  });
  const canActDirectly = isHost || !hostInRoom;
  // Chỉ host và người điều hành (đồng giảng viên, trợ giảng) chia sẻ màn hình thẳng; học sinh luôn phải xin giáo viên cho phép.
  const canShareDirectly = !!isHost || !!canManage;

  const shareBlocked = studentShareBlocked && !isScreenSharing;
  const shareTitle = shareBlocked
    ? STUDENT_SHARE_DISABLED_MESSAGE
    : pendingShareRequest
    ? "Huỷ yêu cầu chia sẻ (đang chờ giáo viên cho phép)"
    : isScreenSharing
      ? "Dừng chia sẻ màn hình"
      : canShareDirectly
        ? "Chia sẻ màn hình"
        : "Xin chia sẻ màn hình";
  const shareLabel = shareBlocked ? "Đã tắt" : pendingShareRequest ? "Huỷ xin" : isScreenSharing ? "Dừng chia sẻ" : canShareDirectly ? "Chia sẻ" : "Xin chia sẻ";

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
        <MediaToggle source={Track.Source.Microphone} onError={setMediaError} onSuccess={() => setMediaError(null)} />
        <MediaToggle source={Track.Source.Camera} onError={setMediaError} onSuccess={() => setMediaError(null)} />
        <ActionButton
          label={shareLabel}
          title={shareTitle}
          icon={shareBlocked ? <MonitorOff size={20} aria-hidden="true" /> : <MonitorUp size={20} aria-hidden="true" />}
          pressed={isScreenSharing}
          tone={pendingShareRequest || shareBlocked ? "warn" : undefined}
          disabled={shareBlocked}
          onClick={handleScreenShareClick}
        />
        {canManage && sessionId && (
          <ActionButton
            label={studentShare.enabled ? "HV chia sẻ: bật" : "HV chia sẻ: tắt"}
            title="Cho phép học viên chia sẻ màn hình"
            icon={studentShare.enabled ? <MonitorUp size={20} aria-hidden="true" /> : <MonitorOff size={20} aria-hidden="true" />}
            pressed={studentShare.enabled}
            tone={studentShare.enabled ? undefined : "warn"}
            disabled={studentShare.pending}
            onClick={() =>
              void studentShare.setEnabled(!studentShare.enabled).then((ok) => {
                if (!ok) setMediaError("Không thể bật/tắt chia sẻ màn hình của học viên. Vui lòng thử lại.");
              })
            }
          />
        )}
        {canManage && onToggleWhiteboardLock && (
          <ActionButton
            label={whiteboardLocked ? "Mở bảng" : "Khoá bảng"}
            title={whiteboardLocked ? "Mở bảng: cho học sinh vẽ" : "Khoá bảng: học sinh chỉ xem, không vẽ được"}
            icon={whiteboardLocked ? <Unlock size={20} aria-hidden="true" /> : <Lock size={20} aria-hidden="true" />}
            pressed={!!whiteboardLocked}
            tone={whiteboardLocked ? "warn" : undefined}
            onClick={() => onToggleWhiteboardLock(!whiteboardLocked)}
          />
        )}
        <span className="rl-actions__sep" aria-hidden="true" />
        <ActionButton
          label={handRaised ? "Hạ tay" : "Giơ tay"}
          title={handRaised ? (handPosition ? `Hạ tay (bạn đang ở vị trí ${handPosition})` : "Hạ tay") : "Giơ tay"}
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
