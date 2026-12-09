'use client';

import {
  LiveKitRoom,
  LayoutContextProvider,
  useDataChannel,
  useLocalParticipant,
  useConnectionState,
  useRoomContext,
  useParticipants,
} from '@livekit/components-react';
import {
  RoomEvent,
  ConnectionState,
  VideoPresets,
  DataPacket_Kind,
  DisconnectReason,
} from 'livekit-client';
import React, { useCallback, useEffect, useState, useRef } from 'react';
import { toast } from 'sonner';
import { livestreamService } from '@/services/livestream.service';
import { shouldDiscardWhiteboardEvent } from './whiteboard-gate';
import { isManagerParticipant } from '../room-manager';
import { publishRoomData } from './room-data-send';
import { isShareResponseForMe } from '../screen-share-approval';
import { RoomActionBar } from '../room-action-bar';
import { RoomHeader, type RoomHeaderInfo } from '../room-header';
import { RoomSidePanel } from '../room-side-panel';
import { VideoStage } from '../video-stage';
import type { SideTab } from '../room-tool-items';
import { isSessionEndedPacket, SESSION_ENDED_TOPIC } from '../session-ended';
import { StudyRoomReporter, type LocalMicState } from './study-room-reporter';
import { ClassPulseTransport, type PulsePublisher } from './class-pulse-transport';
import { LivePollReceiver } from './live-poll-receiver';
import type { LivePollPacket } from '@/lib/live-poll';

interface AssignmentPublishedEvent {
  type: 'assignment_published';
  assignment_id: string;
  title: string;
  language: string[];
  difficulty: string;
  timestamp: string;
}

interface VideoTabProps {
  sessionId?: string;
  token: string;
  serverUrl: string;
  onAssignmentReceived?: (event: AssignmentPublishedEvent) => void;
  onWhiteboardEvent?: (event: any) => void;
  onWhiteboardBroadcasterReady?: (broadcast: (event: any) => void) => void;
  onParticipantsChange?: (participants: {identity: string; name: string; isManager?: boolean}[]) => void;
  onParticipantLeft?: (participant: {identity: string; name: string}) => void;
  onLeave?: () => void;
  /** Chỉ host: kết thúc buổi cho cả phòng (hộp "Rời phòng" của host). */
  onEndSession?: () => Promise<void>;
  pip?: boolean;
  isHost?: boolean;
  /** Người điều hành phòng (host, đồng giảng viên, trợ giảng): hiện nút khoá/mở bảng và tắt mic/camera học sinh. */
  canManage?: boolean;
  /** Khoá (true) hoặc mở (false) bảng vẽ; chỉ dùng khi `canManage`. */
  onToggleWhiteboardLock?: (locked: boolean) => void;
  hostId?: string;
  currentUserName?: string;
  /** User id (danh tính LiveKit) của chính mình: khớp phản hồi duyệt chia sẻ màn hình theo danh tính, không theo tên hiển thị. */
  currentUserId?: string;
  /**
   * Bảng vẽ đang khoá quyền chỉnh sửa — nguồn PHẢI là trạng thái server
   * (`settings.whiteboard_locked` qua GET/lock/unlock, C1 review vòng 2 web PR
   * #18), không phải suy từ việc đã nhận gói LiveKit nào đó. Khi true,
   * `WhiteboardReceiver` bỏ qua event `whiteboard_event`/`whiteboard_control`
   * đến từ người gửi không phải host — đây là bộ lọc bảo vệ CLIENT TRUNG
   * THỰC ở phía người nhận (xem `shouldDiscardWhiteboardEvent`), KHÔNG phải
   * kiểm soát an ninh: một client độc hại vẫn publishData thẳng qua LiveKit
   * được nếu bỏ qua UI gate ở máy của chính nó. An ninh thật nằm ở backend
   * (`SaveSnapshot` từ chối 403 `WHITEBOARD_LOCKED`).
   */
  whiteboardLocked?: boolean;
  /**
   * Gọi khi phiên LiveKit bị ngắt do host kick (`DisconnectReason.PARTICIPANT_REMOVED`,
   * I2 review vòng 2 web PR #18) — trước đây không có nhánh nào, người bị đuổi
   * giữa buổi chỉ thấy phòng đứng im.
   */
  onKicked?: () => void;
  /**
   * Buổi học đã kết thúc: nhận gói `session_ended` của máy chủ hoặc LiveKit ngắt vì phòng bị xoá (`ROOM_DELETED`).
   * Có thể được gọi hai lần (gói rồi tới ngắt kết nối); bên nhận tự chặn lần sau.
   */
  onSessionEnded?: () => void;
  /** Đang giơ tay (theo hàng chờ do RoomClient giữ); nút giơ/hạ tay của thanh hành động gọi `onToggleHand`. */
  handRaised?: boolean;
  /** Vị trí trong hàng chờ giơ tay (1 = được gọi trước); null khi chưa có trong hàng. */
  handPosition?: number | null;
  onToggleHand?: () => void;
  /** Gói nhịp lớp (topic `class_pulse`) gửi riêng tới người điều hành, kèm danh tính người gửi do LiveKit xác thực. */
  onPulsePacket?: (payload: Uint8Array, senderIdentity: string | undefined) => void;
  /** Hàm gửi gói nhịp lớp của phòng này (null khi phòng bị gỡ). */
  onPulsePublisherReady?: (publisher: PulsePublisher | null) => void;
  /** Gói câu hỏi nhanh (topic `live_poll`) do máy chủ phát cho cả phòng hoặc riêng giáo viên. */
  onLivePollPacket?: (packet: LivePollPacket) => void;
  onLivePollReconnected?: () => void;
  /** Thông tin hiện trên thanh tiêu đề gọn (tên buổi, tên lớp, giờ bắt đầu). */
  header?: RoomHeaderInfo;
  /** Tab đang mở của ngăn bên cạnh video (chat, hỏi AI, trợ giảng, người tham gia). */
  sideTab?: SideTab | null;
  onSideTabChange?: (tab: SideTab | null) => void;
  /** Nội dung ngăn bên cho các tab do RoomClient sở hữu (chat, hỏi AI, trợ giảng); tab người tham gia tự dựng. */
  sideContent?: React.ReactNode;
  /** Trợ giảng AI của giáo viên: giữ mount suốt buổi (chỉ ẩn khi không ở tab trợ giảng). */
  assistantPanel?: React.ReactNode;
  /** Thanh công cụ (bên phải trên desktop, dải cuộn ngang trên mobile). */
  toolRail?: React.ReactNode;
  /** Phủ kín vùng video (bảng vẽ) mà không che ngăn bên và thanh công cụ. */
  stageOverlay?: React.ReactNode;
  /** Local LiveKit microphone track + mute state, for the browser fallback AI note-taker. */
  onLocalMicChange?: (mic: LocalMicState) => void;
  /** Room metadata `ai_notes` flag: true while the server note-taker records the whole room. */
  onAiNotesChange?: (on: boolean) => void;
}

export default function VideoTab({
  sessionId,
  token,
  serverUrl,
  onAssignmentReceived,
  onWhiteboardEvent,
  onWhiteboardBroadcasterReady,
  onParticipantsChange,
  onParticipantLeft,
  onLeave,
  onEndSession,
  pip = false,
  isHost = false,
  canManage = false,
  onToggleWhiteboardLock,
  hostId,
  currentUserName = 'User',
  currentUserId,
  whiteboardLocked = false,
  onKicked,
  onSessionEnded,
  handRaised = false,
  handPosition = null,
  onToggleHand,
  onPulsePacket,
  onPulsePublisherReady,
  onLivePollPacket,
  onLivePollReconnected,
  header,
  sideTab = null,
  onSideTabChange,
  sideContent,
  assistantPanel,
  toolRail,
  stageOverlay,
  onLocalMicChange,
  onAiNotesChange,
}: VideoTabProps) {
  const [disconnectReason, setDisconnectReason] = useState<DisconnectReason | undefined>(undefined);
  const [pendingShareRequest, setPendingShareRequest] = useState(false);
  const pendingShareRef = useRef(false);
  const [shareApproved, setShareApproved] = useState(false);
  const [pendingLeaveRequest, setPendingLeaveRequest] = useState(false);
  const [leaveApproved, setLeaveApproved] = useState(false);
  const broadcastRef = useRef<((event: any) => void) | null>(null);

  // Request to share screen.
  //
  // R2-I1 (re-review vòng 2 PR #18 lần 2): trước đây gửi kèm `userId` tự khai
  // trong payload để host lấy `user_id` truyền cho `POST screenshare/start`
  // khi duyệt — một client độc hại có thể khai `userId` của MỘT NGƯỜI KHÁC,
  // khiến host duyệt nhầm quyền publish cho nạn nhân đó thay vì người thật sự
  // gửi yêu cầu. Không còn gửi field này — phía nhận (`handleDataReceived`)
  // đọc thẳng `participant.identity` THẬT của gói LiveKit (không thể giả mạo
  // từ payload) làm `user_id`, khớp đúng quy ước backend `Identity ==
  // userID.String()` (`livestream_service.go:679,711`).
  const handleRequestShare = () => {
    if (broadcastRef.current) {
      broadcastRef.current({ type: 'share_request', name: currentUserName });
      pendingShareRef.current = true;
      setPendingShareRequest(true);
    }
  };

  // Học sinh huỷ yêu cầu, hết thời gian chờ hoặc giáo viên đã rời phòng: thôi chờ và báo người điều hành bỏ thông báo xin chia sẻ.
  const handleCancelShareRequest = useCallback(() => {
    pendingShareRef.current = false;
    setPendingShareRequest(false);
    broadcastRef.current?.({ type: 'share_cancel' });
  }, []);

  // Handle share response. Phản hồi tới sau khi đã huỷ/hết hạn thì bỏ qua: nếu không, học sinh sẽ tự bật chia sẻ ngoài ý muốn.
  const handleShareResponse = (approved: boolean) => {
    if (!pendingShareRef.current) return;
    pendingShareRef.current = false;
    setPendingShareRequest(false);
    if (approved) {
      setShareApproved(true);
    }
  };

  // Người điều hành dừng chia sẻ của một học sinh: thu quyền publish, LiveKit gỡ track ngay.
  const handleStopStudentScreenShare = useCallback(
    async (identity: string) => {
      if (!sessionId) return;
      try {
        await livestreamService.stopScreenShare(sessionId, identity);
      } catch {
        toast.error('Không dừng được chia sẻ màn hình của học sinh. Vui lòng thử lại.');
      }
    },
    [sessionId]
  );

  // Request to leave room
  const handleRequestLeave = () => {
    if (isHost) {
      // Host can leave directly
      onLeave?.();
    } else {
      if (broadcastRef.current) {
        broadcastRef.current({ type: 'leave_request', name: currentUserName });
        setPendingLeaveRequest(true);
      }
    }
  };

  // Handle leave response
  const handleLeaveResponse = (approved: boolean) => {
    setPendingLeaveRequest(false);
    if (approved) {
      setLeaveApproved(true);
    }
  };

  // Auto-leave when approved
  useEffect(() => {
    if (leaveApproved) {
      onLeave?.();
    }
  }, [leaveApproved, onLeave]);

  const handleBroadcasterReady = (broadcast: (event: any) => void) => {
    broadcastRef.current = broadcast;
    onWhiteboardBroadcasterReady?.(broadcast);
  };

  const showParticipants = sideTab === 'participants';
  const closeSide = useCallback(() => onSideTabChange?.(null), [onSideTabChange]);
  // Ổn định tham chiếu: hiệu ứng tự bật chia sẻ (use-room-screen-share) phụ thuộc callback này, nếu đổi mỗi lần render
  // thì hiệu ứng chạy lại giữa chừng và có thể mở hai hộp chọn màn hình.
  const handleShareStarted = useCallback(() => setShareApproved(false), []);

  return (
    <LiveKitRoom
      serverUrl={serverUrl}
      token={token}
      connect={true}
      audio={false}
      video={false}
      // Theme LiveKit (stylesheet nạp ở layout (live)) chỉ áp trong phần tử này nhờ thuộc tính data-lk-theme.
      data-lk-theme="default"
      className="rl-livekit"
      onDisconnected={(reason) => {
        setDisconnectReason(reason);
        // I2 (review vòng 2 web PR #18): backend đã ngắt kết nối LiveKit khi
        // kick (`RemoveParticipant`, livestream_service.go:803) — nhưng trước
        // đây không có nhánh UI nào, người bị đuổi giữa buổi chỉ thấy phòng
        // đứng im. Chỉ xử lý riêng lý do bị kick; các lý do khác (tự rời,
        // server tắt, mất mạng...) giữ nguyên hành vi cũ.
        if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
          onKicked?.();
        } else if (reason === DisconnectReason.ROOM_DELETED) {
          onSessionEnded?.();
        }
      }}
      options={{
        // Camera: lower quality to save bandwidth
        videoCaptureDefaults: {
          resolution: VideoPresets.h540.resolution,
        },
        publishDefaults: {
          videoCodec: 'vp8',
          // Screen share: high quality encoding
          screenShareEncoding: {
            maxBitrate: 3_000_000, // 3 Mbps for clear screen share
            maxFramerate: 30,
          },
        },
      }}
    >
      <LayoutContextProvider>
        {/* Khung đầy đủ luôn giữ mount (chỉ ẩn khi thu nhỏ) để bảng vẽ và trợ giảng không mất trạng thái. Chỉ một
            VideoStage được dựng tại một thời điểm, tránh phát âm thanh hai lần. */}
        {pip && <VideoStage pip handRaised={handRaised} handPosition={handPosition} isHost={isHost} hostId={hostId} disconnectReason={disconnectReason} />}
        <div className="rl-frame" hidden={pip}>
          <RoomHeader {...header} />
          <div className="rl-body">
            <div className="rl-stage">
              {!pip && (
                <VideoStage
                  handRaised={handRaised}
                  handPosition={handPosition}
                  isHost={isHost}
                  hostId={hostId}
                  canManage={isHost || canManage}
                  onStopStudentScreenShare={handleStopStudentScreenShare}
                  disconnectReason={disconnectReason}
                />
              )}
              {stageOverlay && <div className="rl-stage__overlay">{stageOverlay}</div>}
            </div>
            <RoomSidePanel
              sideTab={pip ? null : sideTab}
              onClose={closeSide}
              hostId={hostId}
              sessionId={sessionId}
              canModerate={isHost || canManage}
              sideContent={sideContent}
              assistantPanel={assistantPanel}
            />
            {toolRail}
          </div>
          <RoomActionBar
            onParticipantsClick={() => onSideTabChange?.(showParticipants ? null : 'participants')}
            showParticipants={showParticipants}
            isHost={isHost}
            canManage={canManage}
            whiteboardLocked={whiteboardLocked}
            onToggleWhiteboardLock={onToggleWhiteboardLock}
            hostId={hostId}
            sessionId={sessionId}
            handRaised={handRaised}
            handPosition={handPosition}
            onToggleHand={onToggleHand}
            onLeave={handleRequestLeave}
            onRequestShare={handleRequestShare}
            pendingShareRequest={pendingShareRequest}
            shareApproved={shareApproved}
            onShareStarted={handleShareStarted}
            pendingLeaveRequest={pendingLeaveRequest}
            onDirectLeave={onLeave}
            onEndSession={isHost ? onEndSession : undefined}
            onCancelShareRequest={handleCancelShareRequest}
          />
        </div>
        <AssignmentReceiver onAssignmentReceived={onAssignmentReceived} />
        <SessionEndedReceiver onSessionEnded={onSessionEnded} />
        <WhiteboardReceiver
          onWhiteboardEvent={onWhiteboardEvent}
          onBroadcasterReady={handleBroadcasterReady}
          currentUserName={currentUserName}
          currentUserId={currentUserId}
          isHost={isHost}
          hostId={hostId}
          whiteboardLocked={whiteboardLocked}
          onShareResponse={handleShareResponse}
          onLeaveResponse={handleLeaveResponse}
        />
        <ClassPulseTransport onPacket={onPulsePacket} onPublisherReady={onPulsePublisherReady} />
        <LivePollReceiver onPacket={onLivePollPacket} onReconnected={onLivePollReconnected} />
        <ParticipantsReporter onParticipantsChange={onParticipantsChange} />
        <StudyRoomReporter onLocalMicChange={onLocalMicChange} onAiNotesChange={onAiNotesChange} />
        <ParticipantLeaveNotifier onParticipantLeft={onParticipantLeft} />
      </LayoutContextProvider>
    </LiveKitRoom>
  );
}

/** Listen to LiveKit data channel for assignment_published events */
function AssignmentReceiver({
  onAssignmentReceived,
}: {
  onAssignmentReceived?: (event: AssignmentPublishedEvent) => void;
}) {
  useDataChannel('collaboration', (msg) => {
    try {
      const text = new TextDecoder().decode(msg.payload);
      const data = JSON.parse(text);
      if (data.type === 'assignment_published') {
        onAssignmentReceived?.(data as AssignmentPublishedEvent);
      }
    } catch {
      // ignore malformed messages
    }
  });

  return null;
}

/** Nghe gói `session_ended` máy chủ gửi trước khi xoá phòng (không chờ LiveKit báo ngắt kết nối). */
function SessionEndedReceiver({ onSessionEnded }: { onSessionEnded?: () => void }) {
  useDataChannel(SESSION_ENDED_TOPIC, (msg) => {
    if (isSessionEndedPacket(msg.payload, msg.topic, msg.from?.identity)) onSessionEnded?.();
  });
  return null;
}

/** Listen to LiveKit data channel for whiteboard events */
function WhiteboardReceiver({
  onWhiteboardEvent,
  onBroadcasterReady,
  currentUserName,
  currentUserId,
  isHost,
  hostId,
  whiteboardLocked,
  onShareResponse,
  onLeaveResponse,
}: {
  onWhiteboardEvent?: (event: any) => void;
  onBroadcasterReady?: (broadcast: (event: any) => void) => void;
  currentUserName?: string;
  currentUserId?: string;
  isHost?: boolean;
  hostId?: string;
  whiteboardLocked?: boolean;
  onShareResponse?: (approved: boolean) => void;
  onLeaveResponse?: (approved: boolean) => void;
}) {
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const onWhiteboardEventRef = useRef(onWhiteboardEvent);
  const onBroadcasterReadyRef = useRef(onBroadcasterReady);
  const onShareResponseRef = useRef(onShareResponse);
  const onLeaveResponseRef = useRef(onLeaveResponse);
  const roomRef = useRef(room);
  const connectionRef = useRef(connectionState);

  // Update refs
  onWhiteboardEventRef.current = onWhiteboardEvent;
  onBroadcasterReadyRef.current = onBroadcasterReady;
  onShareResponseRef.current = onShareResponse;
  onLeaveResponseRef.current = onLeaveResponse;
  roomRef.current = room;
  connectionRef.current = connectionState;

  // Listen for data received events
  useEffect(() => {
    if (!room) return;

    const handleDataReceived = (payload: Uint8Array, participant?: any, kind?: DataPacket_Kind, topic?: string) => {
      if (topic !== 'whiteboard') return;

      try {
        const text = new TextDecoder().decode(payload);
        const data = JSON.parse(text);
        // Danh tính THẬT của người gửi (LiveKit `participant.identity`, không
        // thể giả mạo từ payload) — so với `hostId` để xác nhận sự kiện có
        // thực sự đến từ host hay không (issue #58 review vòng 2, §7 "Web
        // phải đổi"). Trước đây chỉ so `data.name` (một field client tự khai
        // trong payload) nên bất kỳ participant nào cũng tự phê duyệt được
        // yêu cầu share/leave của chính mình.
        const senderIsHost = !!hostId && participant?.identity === hostId;
        // Người điều hành khác host (đồng giảng viên, trợ giảng): thuộc tính `manager` trong token LiveKit — xem room-manager.ts.
        const senderIsManager = isManagerParticipant(participant, hostId);

        // R2-I1 (re-review vòng 2 PR #18 lần 2): đính kèm danh tính THẬT của
        // người gửi (không thể giả mạo từ payload) vào mọi event forward lên
        // — dùng cho `share_request` để lấy đúng `user_id` cấp quyền publish,
        // thay vì tin một field tự khai trong payload.
        data.senderIdentity = participant?.identity;
        // Ghi đè cả cờ này để payload tự khai không giả được vai người điều hành.
        data.senderIsManager = senderIsManager;

        // Handle share_response for students — chỉ nhận khi do host hoặc người điều hành gửi và dành cho CHÍNH MÌNH (khớp theo danh tính).
        if (
          data.type === 'share_response' &&
          !isHost &&
          senderIsManager &&
          isShareResponseForMe(data, { id: currentUserId, name: currentUserName })
        ) {
          onShareResponseRef.current?.(data.approved);
        }

        // Handle leave_response for students — chỉ nhận khi đúng là host gửi.
        if (data.type === 'leave_response' && !isHost && data.name === currentUserName && senderIsHost) {
          onLeaveResponseRef.current?.(data.approved);
        }

        // Bảng đang khoá: bỏ qua event vẽ/điều khiển từ người gửi không phải
        // host — bảo vệ client trung thực, không phải kiểm soát an ninh
        // (xem JSDoc `whiteboardLocked` ở trên và `shouldDiscardWhiteboardEvent`).
        if (
          (data.type === 'whiteboard_event' || data.type === 'whiteboard_control') &&
          shouldDiscardWhiteboardEvent({
            senderIdentity: participant?.identity,
            hostId,
            whiteboardLocked,
            senderIsManager,
          })
        ) {
          return;
        }

        // Forward to whiteboard
        onWhiteboardEventRef.current?.(data);
      } catch (error) {
        console.warn('[VideoTab] Bỏ qua gói dữ liệu không đọc được:', error);
      }
    };

    room.on(RoomEvent.DataReceived, handleDataReceived);
    return () => {
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [room, isHost, currentUserName, currentUserId, hostId, whiteboardLocked]);

  // Register broadcast function
  useEffect(() => {
    const broadcast = async (event: any) => {
      const currentRoom = roomRef.current;
      if (connectionRef.current !== ConnectionState.Connected) return;
      if (!currentRoom?.localParticipant) return;

      // Không nuốt lỗi gửi: log + báo người dùng (xem room-data-send.ts).
      await publishRoomData(currentRoom.localParticipant, event, (message) =>
        toast.error(message, { id: 'room-data-send-failed' })
      );
    };

    onBroadcasterReadyRef.current?.(broadcast);
  }, []);

  return null;
}

/** Reports participants list to parent */
function ParticipantsReporter({
  onParticipantsChange,
}: {
  onParticipantsChange?: (participants: {identity: string; name: string; isManager?: boolean}[]) => void;
}) {
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const onChangeRef = useRef(onParticipantsChange);
  onChangeRef.current = onParticipantsChange;

  useEffect(() => {
    // Start with local participant
    const list: {identity: string; name: string; isManager?: boolean}[] = [];

    if (localParticipant) {
      list.push({
        identity: localParticipant.identity,
        name: localParticipant.name || localParticipant.identity || 'You',
        isManager: isManagerParticipant(localParticipant),
      });
    }

    // Add remote participants (exclude local to avoid duplicates)
    participants.forEach(p => {
      if (!localParticipant || p.identity !== localParticipant.identity) {
        list.push({
          identity: p.identity,
          name: p.name || p.identity,
          isManager: isManagerParticipant(p),
        });
      }
    });

    onChangeRef.current?.(list);
  }, [participants, localParticipant]);

  return null;
}

/** Notifies when a participant leaves the room */
function ParticipantLeaveNotifier({
  onParticipantLeft,
}: {
  onParticipantLeft?: (participant: {identity: string; name: string}) => void;
}) {
  const participants = useParticipants();
  const prevParticipantsRef = useRef<Map<string, string>>(new Map());
  const onLeftRef = useRef(onParticipantLeft);
  onLeftRef.current = onParticipantLeft;
  const initializedRef = useRef(false);

  useEffect(() => {
    const currentMap = new Map<string, string>();
    participants.forEach(p => {
      currentMap.set(p.identity, p.name || p.identity);
    });

    // Skip first render to avoid false positives
    if (!initializedRef.current) {
      initializedRef.current = true;
      prevParticipantsRef.current = currentMap;
      return;
    }

    // Find participants who left
    prevParticipantsRef.current.forEach((name, identity) => {
      if (!currentMap.has(identity)) {
        onLeftRef.current?.({ identity, name });
      }
    });

    prevParticipantsRef.current = currentMap;
  }, [participants]);

  return null;
}
