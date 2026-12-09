"use client";

import { useLocalParticipant, useParticipants } from "@livekit/components-react";
import { ParticipantEvent, Track, type LocalParticipant } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { isManagerParticipant } from "./room-manager";
import { canPublishSource } from "./screen-share-approval";
import { useShareRequestExpiry, type ShareRequestExpiry } from "./use-share-request-expiry";

export const NO_APPROVER_MESSAGE = "Giáo viên chưa có trong phòng nên chưa thể xin chia sẻ màn hình.";
export const STUDENT_SHARE_DISABLED_MESSAGE = "Giáo viên đã tắt chia sẻ màn hình cho học viên";
const EXPIRY_MESSAGES: Record<ShareRequestExpiry, string> = {
  timeout: "Giáo viên chưa phản hồi yêu cầu chia sẻ màn hình. Bạn có thể xin lại.",
  "approver-left": "Giáo viên đã rời phòng nên yêu cầu chia sẻ màn hình đã bị huỷ.",
};

/** Báo người điều hành (qua data channel) để họ thu quyền chia sẻ: backend chỉ cho người quản trị gọi `screenshare/stop`. */
async function notifyShareStopped(localParticipant: LocalParticipant) {
  try {
    const payload = new TextEncoder().encode(JSON.stringify({ type: "share_stopped" }));
    await localParticipant.publishData(payload, { reliable: true, topic: "whiteboard" });
  } catch {
    // Best-effort — học sinh đã dừng share ở phía LiveKit của chính mình dù gói không tới người điều hành.
  }
}

/** Người dùng bấm Huỷ ở hộp chọn màn hình của trình duyệt (getDisplayMedia ném NotAllowedError/AbortError). */
export function isPickerCancelled(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name;
  return name === "NotAllowedError" || name === "AbortError";
}

/** Chờ tối đa bao lâu cho quyền chia sẻ màn hình tới client sau khi được duyệt (tín hiệu quyền đi qua kết nối realtime). */
export const SCREEN_SHARE_PERMISSION_WAIT_MS = 10_000;

/**
 * Đợi quyền publish màn hình được LiveKit ÁP DỤNG THẬT trên client cục bộ trước khi gọi
 * `setScreenShareEnabled(true)` (issue #58 review vòng 2 — PR #18 bổ sung).
 *
 * Vì sao cần đợi: khi host duyệt, backend cập nhật quyền `CanPublish` cho học sinh đó trên LiveKit SERVER
 * (`UpdateParticipant`), nhưng client LiveKit của học sinh chỉ biết quyền mới khi tín hiệu đó truyền tới qua kết nối
 * realtime — có độ trễ, không đồng bộ với thời điểm `share_response` (đi qua data channel riêng, nhanh hơn) tới nơi.
 * Gọi `setScreenShareEnabled(true)` ngay khi nhận `share_response approved` có thể chạy TRƯỚC khi quyền thật sự áp dụng,
 * khiến LiveKit từ chối publish dù đã được duyệt.
 */
export function waitForScreenSharePermission(
  localParticipant: LocalParticipant,
  timeoutMs = SCREEN_SHARE_PERMISSION_WAIT_MS
): Promise<boolean> {
  // Đợi đúng NGUỒN màn hình: học sinh tự bật micro/camera nên `canPublish` đã true từ lúc vào phòng, chỉ xét nó thì sẽ gọi
  // setScreenShareEnabled trước khi quyền màn hình tới và LiveKit từ chối.
  const hasPermission = () => canPublishSource(localParticipant.permissions, Track.Source.ScreenShare);
  if (hasPermission()) return Promise.resolve(true);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: boolean) => {
      if (settled) return;
      settled = true;
      localParticipant.off(ParticipantEvent.ParticipantPermissionsChanged, onChanged);
      clearTimeout(timer);
      resolve(result);
    };
    const onChanged = () => {
      if (hasPermission()) finish(true);
    };
    localParticipant.on(ParticipantEvent.ParticipantPermissionsChanged, onChanged);
    const timer = setTimeout(() => finish(hasPermission()), timeoutMs);
  });
}

interface ScreenShareOptions {
  isHost?: boolean;
  /** Đồng giảng viên/trợ giảng: như host, bật/tắt chia sẻ thẳng, không phải xin phép. */
  canManage?: boolean;
  hostId?: string;
  shareApproved?: boolean;
  /** Giáo viên cho phép học viên chia sẻ màn hình (cài đặt buổi). Mặc định bật; tắt thì học viên không xin/chia sẻ được. */
  studentShareEnabled?: boolean;
  onShareStarted?: () => void;
  onRequestShare?: () => void;
  /** Có yêu cầu xin chia sẻ đang chờ duyệt (học sinh). */
  pendingShareRequest?: boolean;
  /** Huỷ yêu cầu đang chờ: học sinh bấm huỷ, hết thời gian chờ hoặc giáo viên rời phòng. */
  onCancelShareRequest?: () => void;
}

/**
 * Toàn bộ luồng chia sẻ màn hình của thanh hành động: theo dõi trạng thái đang chia sẻ, tự bật khi giáo viên duyệt,
 * và quyết định bấm nút nghĩa là bật thẳng, xin phép hay dừng.
 */
export function useRoomScreenShare({
  isHost,
  canManage,
  hostId,
  shareApproved,
  studentShareEnabled = true,
  onShareStarted,
  onRequestShare,
  pendingShareRequest,
  onCancelShareRequest,
}: ScreenShareOptions) {
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  // Lỗi chia sẻ màn hình (PR #18) — hiện rõ cho học sinh khi quyền publish không kịp áp dụng sau khi được duyệt.
  const [shareError, setShareError] = useState<string | null>(null);
  const hostInRoom = hostId ? participants.some((p) => p.identity === hostId) : false;
  // Người duyệt chia sẻ là host hoặc người điều hành khác (đồng giảng viên, trợ giảng), không chỉ host.
  const approverInRoom = participants.some((p) => !p.isLocal && isManagerParticipant(p, hostId));
  const isStudent = !isHost && !canManage;
  const studentShareBlocked = isStudent && !studentShareEnabled;

  useShareRequestExpiry({
    pending: !!pendingShareRequest,
    approverInRoom,
    onExpire: (reason) => {
      onCancelShareRequest?.();
      setShareError(EXPIRY_MESSAGES[reason]);
    },
  });

  // Giáo viên tắt chia sẻ của học viên: huỷ yêu cầu đang chờ (người điều hành bỏ thông báo xin) và báo lý do. Phần đang chia sẻ
  // do backend thu quyền, LiveKit gỡ track nên nhánh unpublish bên dưới tự chạy.
  useEffect(() => {
    if (!studentShareBlocked) return;
    if (pendingShareRequest) onCancelShareRequest?.();
    if (pendingShareRequest || isScreenSharing) setShareError(STUDENT_SHARE_DISABLED_MESSAGE);
    // Chỉ phản ứng lúc cờ chuyển sang tắt; trạng thái chờ/đang chia sẻ đổi sau đó không được báo lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentShareBlocked]);

  // Học sinh dừng chia sẻ bằng bất kỳ cách nào (nút của app, thanh "Stop sharing" của trình duyệt, bị thu quyền): báo người
  // điều hành để họ thu quyền publish, nên chia sẻ lại phải xin duyệt lại.
  useEffect(() => {
    if (!localParticipant || !isStudent) return;
    const onUnpublished = (publication: { source: Track.Source }) => {
      if (publication.source === Track.Source.ScreenShare) void notifyShareStopped(localParticipant);
    };
    localParticipant.on(ParticipantEvent.LocalTrackUnpublished, onUnpublished);
    return () => {
      localParticipant.off(ParticipantEvent.LocalTrackUnpublished, onUnpublished);
    };
  }, [localParticipant, isStudent]);

  useEffect(() => {
    if (!localParticipant) return;
    const check = () => {
      const screenTrack = localParticipant.getTrackPublication(Track.Source.ScreenShare);
      setIsScreenSharing(!!screenTrack && !screenTrack.isMuted);
    };
    check();
    // LocalParticipant phát LocalTrackPublished/LocalTrackUnpublished; TrackPublished/TrackUnpublished chỉ
    // RemoteParticipant phát nên không bao giờ tới đây.
    const events = [
      ParticipantEvent.LocalTrackPublished,
      ParticipantEvent.LocalTrackUnpublished,
      ParticipantEvent.TrackMuted,
      ParticipantEvent.TrackUnmuted,
    ] as const;
    events.forEach((e) => localParticipant.on(e, check));
    return () => events.forEach((e) => localParticipant.off(e, check));
  }, [localParticipant]);

  // Giữ callback mới nhất trong ref: hiệu ứng bên dưới không phụ thuộc danh tính hàm, nên cha re-render không huỷ rồi
  // chạy lại hiệu ứng giữa chừng (có thể mở hai hộp chọn màn hình).
  const onShareStartedRef = useRef(onShareStarted);
  useEffect(() => {
    onShareStartedRef.current = onShareStarted;
  }, [onShareStarted]);

  // Tự bật khi được duyệt — đợi quyền publish LiveKit thật sự áp dụng (xem waitForScreenSharePermission).
  useEffect(() => {
    if (!shareApproved || !localParticipant || isScreenSharing) return;
    if (studentShareBlocked) {
      onShareStartedRef.current?.(); // duyệt tới sau khi giáo viên đã tắt: bỏ, không bật chia sẻ
      return;
    }
    let cancelled = false;

    (async () => {
      const granted = await waitForScreenSharePermission(localParticipant);
      if (cancelled) return;

      if (!granted) {
        setShareError("Giáo viên đã duyệt nhưng quyền chia sẻ màn hình chưa được cấp kịp thời. Vui lòng thử lại.");
        onShareStartedRef.current?.();
        return;
      }

      try {
        await localParticipant.setScreenShareEnabled(true);
        setShareError(null);
      } catch (err) {
        if (!isPickerCancelled(err)) setShareError("Không thể bật chia sẻ màn hình. Vui lòng thử lại.");
      } finally {
        onShareStartedRef.current?.();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [shareApproved, localParticipant, isScreenSharing, studentShareBlocked]);

  // Tự xoá lỗi sau vài giây, tránh dính mãi trên thanh công cụ.
  useEffect(() => {
    if (!shareError) return;
    const t = setTimeout(() => setShareError(null), 6000);
    return () => clearTimeout(t);
  }, [shareError]);

  const handleScreenShareClick = useCallback(async () => {
    if (isHost || canManage) {
      // Host (và người điều hành khác) bật/tắt thẳng — baseline CanPublish của host luôn đầy đủ từ lúc join (backend D3), không cần screenshare/start.
      try {
        await localParticipant?.setScreenShareEnabled(!isScreenSharing);
      } catch (err) {
        // Đóng hộp chọn màn hình là thao tác hợp lệ: im lặng. Lỗi khác thì báo cho giáo viên.
        if (!isPickerCancelled(err)) setShareError("Không thể bật chia sẻ màn hình. Vui lòng thử lại.");
      }
      return;
    }
    if (studentShareBlocked && !isScreenSharing) return; // nút đã khoá; chặn cả lời gọi lọt qua
    if (isScreenSharing) {
      // Học sinh dừng chia sẻ bất cứ lúc nào: dừng publish ở LiveKit; sự kiện unpublish ở trên báo người điều hành thu quyền.
      await localParticipant?.setScreenShareEnabled(false);
    } else if (pendingShareRequest) {
      onCancelShareRequest?.(); // bấm lần nữa khi đang chờ = huỷ yêu cầu
    } else if (!approverInRoom) {
      setShareError(NO_APPROVER_MESSAGE); // không có giáo viên để duyệt: báo ngay, không chờ vô ích
    } else {
      onRequestShare?.();
    }
  }, [isHost, canManage, studentShareBlocked, isScreenSharing, localParticipant, approverInRoom, pendingShareRequest, onCancelShareRequest, onRequestShare]);

  return { isScreenSharing, shareError, studentShareBlocked, hostInRoom, participantCount: participants.length, handleScreenShareClick };
}
