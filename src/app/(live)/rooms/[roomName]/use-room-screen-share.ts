"use client";

import { useLocalParticipant, useParticipants } from "@livekit/components-react";
import { ParticipantEvent, Track, type LocalParticipant } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";

/** Người dùng bấm Huỷ ở hộp chọn màn hình của trình duyệt (getDisplayMedia ném NotAllowedError/AbortError). */
export function isPickerCancelled(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name;
  return name === "NotAllowedError" || name === "AbortError";
}

/** Thời gian học sinh chờ quyền publish tới client sau khi được duyệt (3 giây cũ quá ngắn khi mạng chậm). */
export const SCREEN_SHARE_PERMISSION_TIMEOUT_MS = 10_000;

/** Thông báo khi đã được duyệt nhưng quá hạn chờ mà quyền publish vẫn chưa tới client. */
export const PERMISSION_TIMEOUT_MESSAGE =
  "Giáo viên đã duyệt nhưng sau 10 giây quyền chia sẻ màn hình vẫn chưa được cấp. Hãy bấm Xin chia sẻ lại hoặc tải lại trang.";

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
  timeoutMs = SCREEN_SHARE_PERMISSION_TIMEOUT_MS
): Promise<boolean> {
  const hasPermission = () => !!localParticipant.permissions?.canPublish;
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

/** Báo host (qua data channel) rằng học sinh đã dừng chia sẻ để host gọi REST thu quyền publish. Best-effort. */
async function notifyShareStopped(localParticipant: LocalParticipant): Promise<void> {
  try {
    const payload = new TextEncoder().encode(JSON.stringify({ type: "share_stopped" }));
    await localParticipant.publishData(payload, { reliable: true, topic: "whiteboard" });
  } catch {
    // Học sinh đã dừng share ở phía LiveKit của chính mình dù gói không tới host.
  }
}

interface ScreenShareOptions {
  isHost?: boolean;
  hostId?: string;
  shareApproved?: boolean;
  onShareStarted?: () => void;
  onRequestShare?: () => void;
  onDirectShare?: () => void;
}

/**
 * Toàn bộ luồng chia sẻ màn hình của thanh hành động: theo dõi trạng thái đang chia sẻ, tự bật khi giáo viên duyệt,
 * và quyết định bấm nút nghĩa là bật thẳng, xin phép hay dừng.
 */
export function useRoomScreenShare({ isHost, hostId, shareApproved, onShareStarted, onRequestShare, onDirectShare }: ScreenShareOptions) {
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  // Lỗi chia sẻ màn hình (PR #18) — hiện rõ cho học sinh khi quyền publish không kịp áp dụng sau khi được duyệt.
  const [shareError, setShareError] = useState<string | null>(null);
  const hostInRoom = hostId ? participants.some((p) => p.identity === hostId) : false;
  const isHostRef = useRef(isHost);
  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  // LocalParticipant phát `localTrackPublished`/`localTrackUnpublished` (không phải `trackPublished`/`trackUnpublished`
  // như participant từ xa) — nghe nhầm tên thì trạng thái luôn false và nút không bao giờ chuyển sang "Dừng chia sẻ".
  useEffect(() => {
    if (!localParticipant) return;
    const check = () => {
      const screenTrack = localParticipant.getTrackPublication(Track.Source.ScreenShare);
      setIsScreenSharing(!!screenTrack && !screenTrack.isMuted);
    };
    // Học sinh dừng chia sẻ bằng nút "Dừng chia sẻ" của trình duyệt cũng phải báo host thu quyền publish (share_stopped).
    // Nếu quyền đã mất (host thu trước) thì không cần báo lại.
    const onUnpublished = (pub: { source?: Track.Source }) => {
      check();
      if (isHostRef.current || pub?.source !== Track.Source.ScreenShare) return;
      if (!localParticipant.permissions?.canPublish) return;
      void notifyShareStopped(localParticipant);
    };
    check();
    const events = [ParticipantEvent.LocalTrackPublished, ParticipantEvent.TrackMuted, ParticipantEvent.TrackUnmuted] as const;
    events.forEach((e) => localParticipant.on(e, check));
    localParticipant.on(ParticipantEvent.LocalTrackUnpublished, onUnpublished);
    return () => {
      events.forEach((e) => localParticipant.off(e, check));
      localParticipant.off(ParticipantEvent.LocalTrackUnpublished, onUnpublished);
    };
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
    let cancelled = false;

    (async () => {
      const granted = await waitForScreenSharePermission(localParticipant);
      if (cancelled) return;

      if (!granted) {
        setShareError(PERMISSION_TIMEOUT_MESSAGE);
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
  }, [shareApproved, localParticipant, isScreenSharing]);

  // Tự xoá lỗi sau vài giây, tránh dính mãi trên thanh công cụ.
  useEffect(() => {
    if (!shareError) return;
    const t = setTimeout(() => setShareError(null), 6000);
    return () => clearTimeout(t);
  }, [shareError]);

  const handleScreenShareClick = useCallback(async () => {
    if (isHost) {
      // Host bật/tắt thẳng — baseline CanPublish của host luôn đầy đủ từ lúc join (backend D3), không cần screenshare/start.
      try {
        await localParticipant?.setScreenShareEnabled(!isScreenSharing);
      } catch (err) {
        // Đóng hộp chọn màn hình là thao tác hợp lệ: im lặng. Lỗi khác thì báo cho giáo viên.
        if (!isPickerCancelled(err)) setShareError("Không thể bật chia sẻ màn hình. Vui lòng thử lại.");
      }
      return;
    }
    if (isScreenSharing) {
      // Học sinh dừng chia sẻ bất cứ lúc nào: dừng publish ở LiveKit. Gói `share_stopped` cho host thu quyền được gửi
      // trong handler `localTrackUnpublished` ở trên (chung cho cả nút này lẫn nút "Dừng chia sẻ" của trình duyệt).
      //
      // R2-I2 (re-review vòng 2 PR #18 lần 2): backend chỉ cho actor QUẢN TRỊ được phiên gọi REST `screenshare/stop`
      // (`getManageableSession` trong `StopScreenShare`), học sinh gọi CHẮC CHẮN 403. Nên chỉ báo qua data-channel để
      // HOST (actor hợp lệ) gọi REST hộ — xem `RoomClient.handleWhiteboardEvent` nhánh `share_stopped`.
      try {
        await localParticipant?.setScreenShareEnabled(false);
      } catch {
        setShareError("Không dừng được chia sẻ màn hình. Vui lòng thử lại.");
      }
    } else if (!hostInRoom) {
      onDirectShare?.(); // không có host trong phòng: học sinh được chia sẻ thẳng
    } else {
      onRequestShare?.(); // có host: phải xin phép
    }
  }, [isHost, isScreenSharing, localParticipant, hostInRoom, onDirectShare, onRequestShare]);

  return { isScreenSharing, shareError, hostInRoom, participantCount: participants.length, handleScreenShareClick };
}
