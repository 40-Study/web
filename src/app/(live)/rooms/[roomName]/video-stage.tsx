"use client";

import {
  RoomAudioRenderer,
  isTrackReference,
  useConnectionState,
  useParticipants,
  useTracks,
  type TrackReference,
} from "@livekit/components-react";
import { ConnectionState, DisconnectReason, Track } from "livekit-client";
import { Hand } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { useIsMobile } from "@/lib/meet/use-is-mobile";
import { resolveStageLayout, resolveWaitingState } from "./room-layout-rules";
import { isManagerParticipant } from "./room-manager";
import { resolveStageScreen, sortScreens } from "./screen-share-stage-selection";
import { ScreenShareSwitcher } from "./screen-share-switcher";
import { GridLayout, PipLayout, ScreenLayout, SingleLayout, type StageEntry } from "./video-stage-layouts";

interface VideoStageProps {
  pip?: boolean;
  handRaised?: boolean;
  /** Vị trí trong hàng chờ giơ tay (1 = đầu hàng). */
  handPosition?: number | null;
  isHost?: boolean;
  hostId?: string;
  /** Người điều hành: thấy nút dừng chia sẻ màn hình của học sinh. */
  canManage?: boolean;
  /** Dừng (thu quyền) chia sẻ màn hình của một học sinh theo identity; cần khi `canManage`. */
  onStopStudentScreenShare?: (identity: string) => Promise<void>;
  /** Lý do LiveKit ngắt kết nối (nếu đã ngắt), để chỉ mời "Vào lại phòng" khi thật sự là rớt mạng. */
  disconnectReason?: DisconnectReason;
}

/** Các lý do ngắt mà vào lại phòng không có ý nghĩa: phòng đã bị xoá, tự rời, bị mời ra (xử lý riêng). */
const FINAL_DISCONNECT_REASONS: ReadonlySet<DisconnectReason> = new Set([
  DisconnectReason.ROOM_DELETED,
  DisconnectReason.CLIENT_INITIATED,
  DisconnectReason.PARTICIPANT_REMOVED,
  // Cùng tài khoản vào ở tab khác: vào lại sẽ đá tab kia ra.
  DisconnectReason.DUPLICATE_IDENTITY,
]);

/** Giáo viên lên đầu, rồi đến chính mình, còn lại giữ thứ tự vào phòng. */
function sortEntries(entries: StageEntry[], hostId?: string): StageEntry[] {
  const rank = (e: StageEntry) => (hostId && e.participant.identity === hostId ? 0 : e.participant.isLocal ? 1 : 2);
  return [...entries].sort((a, b) => rank(a) - rank(b));
}

/** Phát hiện mất kết nối sau khi đã vào phòng (không tính lúc đang kết nối lần đầu). */
function useLostConnection(state: ConnectionState): boolean {
  const [wasConnected, setWasConnected] = useState(false);
  useEffect(() => {
    if (state === ConnectionState.Connected) setWasConnected(true);
  }, [state]);
  return wasConnected && state === ConnectionState.Disconnected;
}

export function VideoStage({
  pip = false,
  handRaised = false,
  handPosition = null,
  isHost = false,
  hostId,
  canManage = false,
  onStopStudentScreenShare,
  disconnectReason,
}: VideoStageProps) {
  const isMobile = useIsMobile();
  const connectionState = useConnectionState();
  const participants = useParticipants();
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  );
  const lostConnection = useLostConnection(connectionState);
  // Người xem chọn xem màn hình nào khi có nhiều người cùng chia sẻ; chưa chọn thì mặc định theo thứ tự ưu tiên (host trước).
  const [selectedScreen, setSelectedScreen] = useState<string | null>(null);

  const screens = sortScreens(
    tracks.filter((t): t is TrackReference => t.source === Track.Source.ScreenShare && isTrackReference(t)),
    hostId
  );
  const stageScreen = resolveStageScreen(screens, hostId, selectedScreen);
  const cameraByIdentity = new Map(tracks.filter((t) => t.source === Track.Source.Camera).map((t) => [t.participant.identity, t]));
  const entries = sortEntries(
    participants.map((participant) => ({ participant, trackRef: cameraByIdentity.get(participant.identity) })),
    hostId
  );

  const hasScreenShare = screens.length > 0;
  const layout = resolveStageLayout({ participantCount: entries.length, hasScreenShare, isMobile });
  const hostInRoom = !!hostId && participants.some((p) => p.identity === hostId);
  // Chỉ kết luận "chưa có ai" khi đã kết nối thật; đang kết nối hay đã mất kết nối thì danh sách người chưa đáng tin.
  const waiting =
    connectionState === ConnectionState.Connected
      ? resolveWaitingState({
          isHost,
          hostInRoom,
          remoteCount: participants.filter((p) => !p.isLocal).length,
          hasScreenShare,
        })
      : null;

  let content: React.ReactNode;
  if (pip) {
    content = <PipLayout screen={stageScreen} entry={entries[0]} hostId={hostId} />;
  } else if (layout.mode === "screen" && stageScreen) {
    const activeIdentity = stageScreen.participant.identity;
    const stoppable = canManage && !!onStopStudentScreenShare && !stageScreen.participant.isLocal && !isManagerParticipant(stageScreen.participant, hostId);
    content = (
      <ScreenLayout
        screen={stageScreen}
        entries={entries}
        hostId={hostId}
        controls={
          <ScreenShareSwitcher
            screens={screens}
            activeIdentity={activeIdentity}
            onSelect={setSelectedScreen}
            canStopActive={stoppable}
            onStopActive={(identity) => onStopStudentScreenShare?.(identity) ?? Promise.resolve()}
          />
        }
      />
    );
  } else if (layout.mode === "single") {
    content = <SingleLayout entry={entries[0]} hostId={hostId} waiting={waiting} />;
  } else if (layout.mode === "grid") {
    content = <GridLayout entries={entries} hostId={hostId} layout={layout} />;
  } else {
    content = (
      <div className="rl-center">
        <div className="rl-waiting" role="status">
          <div className="rl-waiting__title">{connectionState === ConnectionState.Disconnected ? "Chưa kết nối" : "Đang kết nối..."}</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }} data-testid="video-stage" data-layout={pip ? "pip" : layout.mode}>
      {content}
      <RoomAudioRenderer />
      {handRaised && (
        <div className="rl-hand" role="status" style={pip ? { top: 4, left: 4, padding: "0.125rem 0.25rem" } : undefined}>
          <Hand size={pip ? 12 : 16} aria-hidden="true" />
          {!pip && <span>{handPosition ? `Bạn đang ở vị trí ${handPosition}` : "Bạn đang giơ tay"}</span>}
        </div>
      )}
      {lostConnection && !pip && disconnectReason === DisconnectReason.ROOM_DELETED && (
        <div className="rl-banner" role="status">
          <span>Buổi học đã kết thúc.</span>
        </div>
      )}
      {lostConnection && !pip && (disconnectReason === undefined || !FINAL_DISCONNECT_REASONS.has(disconnectReason)) && (
        <div className="rl-banner" role="alert">
          <span>Mất kết nối với phòng học.</span>
          <Button type="button" size="sm" className="h-auto min-h-9" onClick={() => window.location.reload()}>
            Vào lại phòng
          </Button>
        </div>
      )}
    </div>
  );
}
