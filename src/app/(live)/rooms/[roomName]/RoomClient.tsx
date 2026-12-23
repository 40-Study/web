'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import VideoTab from './tabs/VideoTab';
import WhiteboardTab from './tabs/WhiteboardTab';
import SandboxTab from './tabs/SandboxTab';
import ChatTab from './tabs/ChatTab';
import { useChatUnread } from './use-chat-unread';
import ExercisePanel from './tabs/ExercisePanel';
import AssignmentWorkOverlay from './tabs/AssignmentWorkOverlay';
import { TimerModal, MinimizedTimer, RandomPickerModal, HandRaisedNotification, LeaveRequestNotification, ShareRequestNotification, ResponseNotification } from './tabs/HostTools';
import SharedBoardPanel, { StudentMiniBoard, BoardData } from './tabs/SharedBoardPanel';
import { api, MeetApiError } from '@/lib/meet/api';
import { Button } from '@/components/ui/button';
import { resolveTimerRestartDuration } from './room-timer';
import { applyWhiteboardLock } from './whiteboard-lock';
import { parseSessionSettings } from './session-settings';
import { RecordingControls } from './recording-controls';
import { canManageLiveRecording } from './recording-state';
import { retryWithBackoff, RetryAbortedError, SESSION_DETAIL_RETRY_DELAYS_MS } from './retry-with-backoff';
import { livestreamService } from '@/services/livestream.service';
import { useAuthStore } from '@/stores/auth.store';
import { useSuppressAiAssistant } from '@/components/ai/global/ai-assistant-suppression';
import { resolveRoleAwareHref } from '@/lib/routes';
import { queryClient } from '@/lib/query-client';
import { isAlreadyEndedError } from './session-ended';
import { toast } from 'sonner';
import { liveSessionKeys } from '@/hooks/queries/use-live-sessions';
import { classScheduleKeys } from '@/hooks/queries/use-class-schedule';
import { mapOrgRoleToSystemRole } from '@/lib/role-resolution';
import { StudyTeacherPanel } from "@/components/study-assist/study-teacher-panel";
import { LiveAiQaPanel } from "@/components/study-assist/live-ai-qa-panel";
import { StudentAttentionLayer } from "@/components/study-assist/student-attention-layer";
import { AiNotesBadge } from "@/components/study-assist/ai-notes-badge";
import type { LocalMicState } from './tabs/study-room-reporter';
import { showStudentAttention } from './student-attention-gate';
import { RoomToolRail } from './room-tool-rail';
import { useRandomPicker } from './use-random-picker';
import { useHandRaiseQueue } from './use-hand-raise-queue';
import { useClassPulse } from './use-class-pulse';
import { ClassPulsePanel } from './class-pulse-panel';
import { AttentionPrivacyPopover } from './attention-privacy-popover';
import { useLivePolls } from './use-live-polls';
import { LivePollPanel } from './live-poll-panel';
import { LivePollStudentCard } from './live-poll-student-card';
import { useLeaveRoomOnExit } from './use-leave-room-on-exit';
import { buildToolItems, type SideTab } from './room-tool-items';
import type { RoomHeaderInfo } from './room-header';
import './room-layout.css';
import { isFromRoomManager, isShareResponseForMe } from './screen-share-approval';
import { shouldRevokeScreenShare } from './room-manager';
import { AssignmentNotificationToast } from './assignment-notification-toast';
import { StudentAssignmentListModal, type StudentAssignmentItem } from './student-assignment-list-modal';

type AssignmentNotification = StudentAssignmentItem;

interface RoomNotification {
  type: 'timer' | 'random_pick' | 'note' | 'hand_raised';
  data: any;
}

export default function RoomClient({
  sessionId,
  token,
  serverUrl,
  livekitRoomName,
  initialUser,
  initialHostId,
  initialCanManage = false,
}: {
  sessionId: string;
  token: string;
  serverUrl: string;
  livekitRoomName: string;
  initialUser: { id: string; name: string };
  /**
   * `host_id` server trả kèm khi vào phòng (POST /livestream/:id/join). Có thì biết ngay ai là host, không phụ thuộc
   * GET /livestream/:id (qua ngrok/LiveKit chậm có thể lỗi khiến host bị hiện giao diện học sinh). Chỉ quyết định giao
   * diện — mọi thao tác host vẫn do backend kiểm quyền.
   */
  initialHostId?: string | null;
  /**
   * `can_manage` server trả kèm khi vào phòng: host, đồng giảng viên, trợ giảng, admin. Họ được khoá bảng và tắt mic/camera
   * học sinh như host. Chỉ quyết định giao diện — mọi thao tác vẫn do backend kiểm quyền.
   */
  initialCanManage?: boolean;
}) {
  const router = useRouter();
  // Đã xử lý "buổi kết thúc" (tự bấm kết thúc, hoặc nhận session_ended / ROOM_DELETED): chỉ báo và rời phòng một lần.
  const sessionEndedRef = useRef(false);
  useLeaveRoomOnExit(sessionId, sessionEndedRef);
  const activeRole = useAuthStore((s) => s.activeRole);
  const roles = useAuthStore((s) => s.roles);
  // Ngăn bên cạnh video (chat, hỏi AI, trợ giảng, người tham gia): chỉ một tab mở một lúc. Desktop gắn cạnh video,
  // mobile mở thành ngăn kéo phủ vùng nội dung — do CSS (room-layout.css) quyết định.
  const [sideTab, setSideTab] = useState<SideTab | null>(null);
  const [sessionInfo, setSessionInfo] = useState<RoomHeaderInfo>({});
  // Study assist: local mic for the browser note-taker fallback, server note-taker flag from room metadata,
  // and whether the browser mic is recording (drives the "AI notes on" badge).
  const [localMic, setLocalMic] = useState<LocalMicState>({ track: null, muted: true });
  const [serverNotesOn, setServerNotesOn] = useState(false);
  const [browserNotesOn, setBrowserNotesOn] = useState(false);
  const [showSandbox, setShowSandbox] = useState(false);
  const [showWhiteboard, setShowWhiteboard] = useState(false);
  const [showExercises, setShowExercises] = useState(false);
  // Tăng khi AI giao bài giúp giáo viên để ExercisePanel đang mở tải lại danh sách.
  const [exerciseRefreshKey, setExerciseRefreshKey] = useState(0);

  // Z-index management for floating panels
  const [zIndexCounter, setZIndexCounter] = useState(200);
  const [panelZIndex, setPanelZIndex] = useState<Record<string, number>>({
    exercises: 200,
    sharedBoard: 200,
    timer: 200,
    randomPicker: 200,
  });

  const bringToFront = useCallback((panelId: string) => {
    setZIndexCounter(prev => {
      const newZ = prev + 1;
      setPanelZIndex(pz => ({ ...pz, [panelId]: newZ }));
      return newZ;
    });
  }, []);
  const [notification, setNotification] = useState<AssignmentNotification | null>(null);
  const [activeAssignment, setActiveAssignment] = useState<AssignmentNotification | null>(null);
  const [assignmentList, setAssignmentList] = useState<AssignmentNotification[]>([]);
  const [submittedAssignments, setSubmittedAssignments] = useState<Set<string>>(new Set());
  const [showAssignmentList, setShowAssignmentList] = useState(false);
  const currentUserId = initialUser.id;
  const currentUserName = initialUser.name;
  const [hostId, setHostId] = useState<string | null>(initialHostId || null);
  // I3 (review vòng 2 web PR #18): tách "chưa biết/lỗi" khỏi "hostId=null vì
  // chưa fetch xong" để hiện lỗi rõ ràng thay vì âm thầm chặn hết thao tác
  // gate/duyệt (hostId=null vẫn giữ nguyên tác dụng chặn — có chủ đích, fail
  // closed khi không xác định được host).
  // Tải chi tiết buổi học (GET /livestream/:id) thất bại sau mọi lượt thử. Chưa biết host thì báo "không xác định được
  // giáo viên"; đã biết (host_id từ lúc vào phòng) thì chỉ báo thiếu thông tin buổi học (tiêu đề, trạng thái bảng vẽ).
  const [detailError, setDetailError] = useState(false);
  const detailSessionRef = useRef(sessionId);
  // Tăng để chạy lại việc tải chi tiết buổi học (nút "Thử lại" trên thông báo lỗi).
  const [detailReloadKey, setDetailReloadKey] = useState(0);
  const [remoteWhiteboardEvent, setRemoteWhiteboardEvent] = useState<any>(null);
  const [whiteboardShared, setWhiteboardShared] = useState(false);
  const [whiteboardPublished, setWhiteboardPublished] = useState(false);
  const whiteboardBroadcastRef = useRef<((event: any) => void) | null>(null);

  // Timer state
  const [showTimer, setShowTimer] = useState(false);
  const [timerMinimized, setTimerMinimized] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerPaused, setTimerPaused] = useState(false);
  const [timerLeft, setTimerLeft] = useState(0);
  const [timerTotal, setTimerTotal] = useState(0);
  const [timerPosition, setTimerPosition] = useState({ x: 100, y: 100 });
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Hand state (hàng chờ giơ tay nằm ở useHandRaiseQueue)
  const [leaveRequestName, setLeaveRequestName] = useState<string | null>(null);
  const [shareRequestName, setShareRequestName] = useState<string | null>(null);
  // `user_id` THẬT của học sinh đang xin chia sẻ — từ `senderIdentity` (danh
  // tính LiveKit xác thực của gói `share_request`, R2-I1), không phải field
  // tự khai trong payload — cần để gọi đúng `POST screenshare/start` với
  // target đúng người khi host duyệt; tên hiển thị (`shareRequestName`)
  // không đủ để xác định.
  const [shareRequestUserId, setShareRequestUserId] = useState<string | null>(null);
  // Duyệt chia sẻ màn hình đang gọi backend — chặn double-click trong lúc chờ.
  const [approvingShare, setApprovingShare] = useState(false);
  const [responseMessage, setResponseMessage] = useState<{ type: 'leave' | 'share'; approved: boolean } | null>(null);
  // Lớp của buổi học (để công cụ Quay ngẫu nhiên lấy danh sách cả lớp).
  const [sessionClassId, setSessionClassId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<{identity: string; name: string; isManager?: boolean}[]>([]);
  const [participantLeftName, setParticipantLeftName] = useState<string | null>(null);

  // Shared board state
  const [showSharedBoard, setShowSharedBoard] = useState(false);
  const [sharedBoardPublished, setSharedBoardPublished] = useState(false);
  const [studentBoards, setStudentBoards] = useState<Map<string, BoardData>>(new Map());

  // Chat message handler ref (for real-time via LiveKit)
  const chatMessageHandlerRef = useRef<((msg: any) => void) | null>(null);
  const { unread: chatUnreadCount, noteIncoming: noteIncomingChat } = useChatUnread(sideTab === 'chat');

  // Play notification sound using Web Audio API
  const playNotificationSound = useCallback(() => {
    try {
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.frequency.value = 880; // A5 note
      oscillator.type = 'sine';

      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.3);

      // Play second beep
      setTimeout(() => {
        const osc2 = audioContext.createOscillator();
        const gain2 = audioContext.createGain();
        osc2.connect(gain2);
        gain2.connect(audioContext.destination);
        osc2.frequency.value = 1100; // Higher note
        osc2.type = 'sine';
        gain2.gain.setValueAtTime(0.3, audioContext.currentTime);
        gain2.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
        osc2.start(audioContext.currentTime);
        osc2.stop(audioContext.currentTime + 0.2);
      }, 150);
    } catch {}
  }, []);

  const isHost = currentUserId !== null && hostId !== null && currentUserId === hostId;
  // Người điều hành phòng = host + đồng giảng viên/trợ giảng/admin (server báo `can_manage`): khoá bảng, tắt mic học sinh.
  const isManager = isHost || initialCanManage;
  const randomPicker = useRandomPicker({ isHost, hostId, classId: sessionClassId, participants, broadcastRef: whiteboardBroadcastRef });
  const handleRandomEvent = randomPicker.handleEvent;
  // Hàng chờ giơ tay (host giữ nguồn sự thật, phát lại cho cả phòng) và "Nhịp lớp" (trạng thái chú ý gửi riêng tới người điều hành).
  const hand = useHandRaiseQueue({ isHost, hostId, selfIdentity: currentUserId, selfName: currentUserName, roomId: sessionId, participants, broadcastRef: whiteboardBroadcastRef, onNewHand: playNotificationSound });
  const handleHandEvent = hand.handleEvent;
  const classPulse = useClassPulse({ isManager, hostId, selfIdentity: currentUserId, participants });
  // Câu hỏi nhanh: REST là nguồn sự thật, gói `live_poll` của máy chủ chỉ cập nhật tức thời.
  const livePolls = useLivePolls({ sessionId });
  // Ghi hình (C3): backend cho host, GV lớp, instructor khoá và admin (ManageableSession). Web không biết chắc ai là GV
  // lớp/instructor, nên hiện nút cho host + vai TEACHER/SYSTEM_ADMIN; người không đủ quyền nhận 403 có câu riêng.
  // Học viên đang mở bài tập/trắc nghiệm được giao trong phòng: ẩn trợ lý AI nổi cho tới khi đóng bài.
  useSuppressAiAssistant(!!activeAssignment && !isHost);
  const canManageRecording = canManageLiveRecording(isHost, mapOrgRoleToSystemRole(activeRole, roles) ?? activeRole);

  useEffect(() => {
    // Fetch session để lấy host_id VÀ trạng thái khoá bảng ban đầu (C1 —
    // whiteboard_locked là nguồn sự thật server, học sinh/host vào muộn đọc
    // ngay ở đây thay vì đợi một gói LiveKit không bao giờ tới nếu là chính
    // người vừa khoá/mở khoá).
    //
    // R2-C1 (re-review vòng 2 PR #18 lần 2): backend trả `settings` là CHUỖI
    // JSON đã json.Marshal (`dto.LivestreamResponseDTO.Settings string`),
    // KHÔNG phải object lồng — đọc thẳng `.whiteboard_locked` trên field kiểu
    // string luôn ra `undefined`, khiến seed trước đây luôn rơi về mặc định
    // `false` bất kể trạng thái thật. `parseSessionSettings` parse an toàn cả
    // hai dạng và fail-closed (locked=true) nếu parse lỗi.
    //
    // Gọi lỗi (mạng chậm, LiveKit treo phía backend) thì thử lại có giãn cách; huỷ khi rời phòng/đổi buổi. Hết lượt thử
    // thì hiện thông báo kèm nút "Thử lại".
    const controller = new AbortController();
    // Chỉ khi đổi sang buổi khác mới bỏ host cũ. Bấm "Thử lại" KHÔNG đụng tới hostId: host không bao giờ bị lật sang
    // giao diện học sinh trong lúc tải lại.
    if (detailSessionRef.current !== sessionId) {
      detailSessionRef.current = sessionId;
      setHostId(initialHostId || null);
      setSessionInfo({});
      setSessionClassId(null);
    }
    setDetailError(false);
    retryWithBackoff(
      () => api.get<{ data: { host_id: string; settings?: unknown } }>(`/livestream/${sessionId}`, { signal: controller.signal }),
      { delaysMs: SESSION_DETAIL_RETRY_DELAYS_MS, signal: controller.signal },
    )
      .then((res: any) => {
        if (controller.signal.aborted) return;
        const hid = res?.data?.host_id || res?.host_id || '';
        if (hid) setHostId(hid);
        const detail = res?.data ?? res;
        setSessionInfo({ title: detail?.title, className: detail?.class_name, startedAt: detail?.started_at });
        setSessionClassId(detail?.class_id || null);
        setDetailError(false);
        const { whiteboardLocked: locked } = parseSessionSettings(res?.data?.settings ?? res?.settings);
        setWhiteboardPublished(!locked);
      })
      .catch((err) => {
        if (err instanceof RetryAbortedError || controller.signal.aborted) return;
        console.error('[RoomClient] Failed to fetch session detail:', err);
        // Không đổi hostId: chưa biết host thì vẫn null (fail closed), đã biết từ lúc vào phòng thì giữ nguyên.
        setDetailError(true);
      });
    return () => controller.abort();
  }, [sessionId, initialHostId, detailReloadKey]);

  useEffect(() => {
    // Fetch published assignments for this session
    api.get<{ data: Array<{ id: string; title: string; language: string[]; difficulty: string; start_time?: string; end_time?: string }> }>(`/assignments?session_id=${sessionId}`)
      .then(async (res: any) => {
        const assignments = res?.data || [];
        const mapped = assignments.map((a: any) => ({
          assignment_id: a.id,
          title: a.title,
          language: a.language || [],
          difficulty: a.difficulty || 'medium',
          start_time: a.start_time,
          end_time: a.end_time,
        }));
        setAssignmentList(mapped);

        // Check which assignments have been submitted by this user
        if (mapped.length > 0) {
          const submitted = new Set<string>();
          for (const a of mapped) {
            try {
              const subRes = await api.get<{ data: any[] }>(`/submissions/my/${a.assignment_id}?user_id=${currentUserId}`);
              if (subRes.data && subRes.data.length > 0) {
                submitted.add(a.assignment_id);
              }
            } catch {
              // No submission found
            }
          }
          setSubmittedAssignments(submitted);
        }
      })
      .catch((err) => {
        console.error('[RoomClient] Failed to fetch assignments:', err);
      });
  }, [sessionId, currentUserId]);

  const handleLeave = () => {
    // Giáo viên (host) về lịch giảng dạy; người khác về trang chủ như cũ.
    router.push(isHost ? resolveRoleAwareHref('/schedule', mapOrgRoleToSystemRole(activeRole, roles) ?? activeRole) : '/');
    router.refresh();
  };

  // Host kết thúc buổi cho cả phòng (cùng API "kết thúc thủ công" của trang lịch). Lỗi để hộp thoại tự báo.
  const handleEndSession = useCallback(async () => {
    // Phòng bị xoá ngay sau khi API trả về: host đã tự rời qua hộp thoại, không báo thêm "buổi đã kết thúc".
    sessionEndedRef.current = true;
    try {
      await livestreamService.end(sessionId);
    } catch (err) {
      // Chỉ 409 ERR_LIVE_ALREADY_ENDED (host khác, hết giờ, hoặc bấm lần hai) là mục tiêu đã đạt; 409 "chưa bắt đầu" là lỗi thật.
      if (!isAlreadyEndedError(err)) {
        sessionEndedRef.current = false;
        throw err;
      }
    }
    // Phòng nằm ngoài các trang lịch: làm mới để buổi hiện "đã kết thúc" khi giáo viên về lịch.
    queryClient.invalidateQueries({ queryKey: liveSessionKeys.all });
    queryClient.invalidateQueries({ queryKey: classScheduleKeys.all });
  }, [sessionId]);

  // Buổi bị kết thúc từ nơi khác (giáo viên bấm kết thúc, job hết giờ): rời phòng, báo "Buổi học đã kết thúc" và làm mới lịch
  // để nút "Vào phòng" biến mất ngay.
  const handleSessionEnded = useCallback(() => {
    if (sessionEndedRef.current) return;
    sessionEndedRef.current = true;
    queryClient.invalidateQueries({ queryKey: liveSessionKeys.all });
    queryClient.invalidateQueries({ queryKey: classScheduleKeys.all });
    toast.info('Buổi học đã kết thúc');
    router.push(isHost ? resolveRoleAwareHref('/schedule', mapOrgRoleToSystemRole(activeRole, roles) ?? activeRole) : '/');
    router.refresh();
  }, [router, isHost, activeRole, roles]);

  // Shared board handlers
  const handleSharedBoardPublishChange = useCallback((published: boolean) => {
    setSharedBoardPublished(published);
    if (whiteboardBroadcastRef.current) {
      whiteboardBroadcastRef.current({
        type: published ? 'shared_board_publish' : 'shared_board_unpublish',
      });
    }
  }, []);

  const handleStudentBoardUpdate = useCallback((identity: string, data: BoardData) => {
    setStudentBoards(prev => {
      const newMap = new Map(prev);
      newMap.set(identity, data);
      return newMap;
    });
  }, []);

  const handleAssignmentReceived = useCallback((event: {
    assignment_id: string;
    title: string;
    language: string[];
    difficulty: string;
    timestamp: string;
    start_time?: string;
    end_time?: string;
  }) => {
    const assignment = {
      assignment_id: event.assignment_id,
      title: event.title,
      language: event.language,
      difficulty: event.difficulty,
      start_time: event.start_time,
      end_time: event.end_time,
    };

    // Add to assignment list (avoid duplicates)
    setAssignmentList(prev => {
      if (prev.some(a => a.assignment_id === assignment.assignment_id)) return prev;
      return [...prev, assignment];
    });

    // Only show notification to students (not host/teacher)
    if (!isHost) {
      setNotification(assignment);
    }
  }, [isHost]);

  // Giáo viên giao bài từ thẻ AI: báo học sinh y như ExercisePanel và làm mới bảng bài tập đang mở.
  const handleAiAssignmentPublished = useCallback(
    ({ assignmentId, title }: { assignmentId: string; title: string }) => {
      whiteboardBroadcastRef.current?.({ type: 'exercise_published', assignmentId, title, senderId: currentUserId });
      setExerciseRefreshKey((k) => k + 1);
    },
    [currentUserId]
  );

  const handleOpenAssignment = () => {
    if (notification) {
      setActiveAssignment(notification);
      setNotification(null);
    }
  };

  // C1 (review vòng 2 web PR #18): host bấm khoá/mở khoá => gọi REST TRƯỚC,
  // chỉ cập nhật state cục bộ khi request thành công, rồi mới broadcast cho
  // người khác. Trước đây `whiteboardPublished` chỉ đổi khi NHẬN gói LiveKit
  // — không bao giờ xảy ra với chính người gửi — nên host tự khoá vĩnh viễn
  // client của chính mình.
  const handleToggleWhiteboardLock = useCallback(async (locked: boolean) => {
    const result = await applyWhiteboardLock(sessionId, locked);
    if (result.ok) {
      setWhiteboardPublished(!result.locked);
      whiteboardBroadcastRef.current?.({
        type: 'whiteboard_control',
        action: result.locked ? 'unpublish' : 'publish',
        senderId: currentUserId,
      });
    } else {
      console.error('[RoomClient] Failed to toggle whiteboard lock:', result.error);
      window.alert('Không thể khoá/mở khoá bảng vẽ. Vui lòng thử lại.');
    }
  }, [sessionId, currentUserId]);

  // I2 (review vòng 2 web PR #18): backend đã ngắt kết nối LiveKit khi kick,
  // nhưng trước đây không có nhánh UI nào cho người bị đuổi giữa buổi.
  const handleKicked = useCallback(() => {
    window.alert('Bạn đã bị mời ra khỏi buổi học này bởi giáo viên.');
    // Q5-T15 (L2): người bị mời ra có thể là giảng viên dự thính; /my-courses của họ sẽ bị guard đá lại kèm toast.
    router.push(resolveRoleAwareHref('/my-courses', mapOrgRoleToSystemRole(activeRole, roles) ?? activeRole));
  }, [router, activeRole, roles]);

  const handleWhiteboardEvent = useCallback((event: any) => {
    // Whiteboard events
    if (event?.type === 'whiteboard_event' || event?.type === 'whiteboard_control' || event?.type === 'cursor') {
      setRemoteWhiteboardEvent(event);
      if (event?.type === 'whiteboard_control') {
        // Share: controls visibility for students
        if (event.action === 'share') {
          setWhiteboardShared(true);
          if (!isHost) setShowWhiteboard(true);
        } else if (event.action === 'unshare') {
          setWhiteboardShared(false);
          if (!isHost) setShowWhiteboard(false);
        }
        // Lock/Unlock: controls edit permission
        else if (event.action === 'publish') {
          setWhiteboardPublished(true);
        } else if (event.action === 'unpublish') {
          setWhiteboardPublished(false);
        }
      }
      return;
    }

    // Timer events
    if (event?.type === 'timer') {
      if (event.action === 'start') {
        setShowTimer(true);
        setTimerRunning(true);
        setTimerPaused(false);
        setTimerLeft(event.duration);
        setTimerTotal(event.duration);
        if (event.position) setTimerPosition(event.position);
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
          setTimerLeft(t => {
            if (t <= 1) {
              if (timerRef.current) clearInterval(timerRef.current);
              return 0;
            }
            return t - 1;
          });
        }, 1000);
      } else if (event.action === 'stop') {
        setTimerRunning(false);
        setTimerPaused(false);
        setShowTimer(false);
        setTimerTotal(0);
        if (timerRef.current) clearInterval(timerRef.current);
      } else if (event.action === 'pause') {
        setTimerPaused(true);
        if (timerRef.current) clearInterval(timerRef.current);
      } else if (event.action === 'resume') {
        setTimerPaused(false);
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
          setTimerLeft(t => {
            if (t <= 1) {
              if (timerRef.current) clearInterval(timerRef.current);
              return 0;
            }
            return t - 1;
          });
        }, 1000);
      } else if (event.action === 'restart') {
        setTimerPaused(false);
        setTimerLeft(resolveTimerRestartDuration(event.duration, timerTotal));
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
          setTimerLeft(t => {
            if (t <= 1) {
              if (timerRef.current) clearInterval(timerRef.current);
              return 0;
            }
            return t - 1;
          });
        }, 1000);
      } else if (event.action === 'move' && event.position) {
        setTimerPosition(event.position);
      } else if (event.action === 'show') {
        setShowTimer(true);
        if (event.position) setTimerPosition(event.position);
      } else if (event.action === 'hide') {
        setShowTimer(false);
        setTimerRunning(false);
        setTimerPaused(false);
        setTimerTotal(0);
        if (timerRef.current) clearInterval(timerRef.current);
      }
      return;
    }

    // Random picker events
    if (handleRandomEvent(event)) return;

    // Giơ tay: hàng chờ, gói hand_queue, yêu cầu đồng bộ
    if (handleHandEvent(event)) return;

    // Leave request events
    if (event?.type === 'leave_request') {
      if (isHost && event.name) {
        setLeaveRequestName(event.name);
        playNotificationSound();
      }
      return;
    }

    // Share request events
    if (event?.type === 'share_request') {
      // Mọi người điều hành (host, đồng giảng viên) đều thấy và duyệt được; backend kiểm quyền thật khi gọi screenshare/start.
      if (isManager && event.name) {
        setShareRequestName(event.name);
        // R2-I1 (re-review vòng 2 PR #18 lần 2): lấy `user_id` từ
        // `senderIdentity` — danh tính THẬT của người gửi mà `VideoTab`'s
        // `handleDataReceived` đính vào từ `participant.identity` của gói
        // LiveKit (không thể giả mạo), KHÔNG còn từ field `userId` tự khai
        // trong payload nữa (client độc hại có thể khai user_id của MỘT
        // NGƯỜI KHÁC để lừa host duyệt nhầm quyền publish cho nạn nhân đó).
        setShareRequestUserId(typeof event.senderIdentity === 'string' ? event.senderIdentity : null);
        playNotificationSound();
      }
      return;
    }

    // Học sinh huỷ yêu cầu (hoặc hết hạn chờ): bỏ thông báo xin chia sẻ của đúng học sinh đó.
    if (event?.type === 'share_cancel') {
      if (isManager && typeof event.senderIdentity === 'string' && event.senderIdentity === shareRequestUserId) {
        setShareRequestName(null);
        setShareRequestUserId(null);
      }
      return;
    }

    // R2-I2 (re-review vòng 2 PR #18 lần 2): học sinh tự dừng chia sẻ không
    // còn tự gọi REST screenshare/stop nữa — backend chỉ cho actor QUẢN TRỊ
    // được phiên gọi (`getManageableSession` trong `StopScreenShare`), học
    // sinh gọi CHẮC CHẮN 403; bản cũ nuốt lỗi đó bằng `.catch(() => {})` nên
    // trông như "best effort" nhưng thực ra không bao giờ thành công. Giờ học
    // sinh chỉ báo qua data-channel, một người điều hành (actor hợp lệ) gọi REST hộ.
    if (event?.type === 'share_stopped') {
      // Gói tới mọi người điều hành nhưng chỉ MỘT người gọi API thu hồi: host nếu có mặt, không thì người điều hành đứng đầu.
      const shouldRevoke = shouldRevokeScreenShare({ selfId: currentUserId, selfIsManager: isManager, hostId, participants });
      if (shouldRevoke && typeof event.senderIdentity === 'string' && event.senderIdentity) {
        livestreamService.stopScreenShare(sessionId, event.senderIdentity).catch((err) => {
          console.error('[RoomClient] Failed to revoke screen share permission after student stop:', err);
        });
      }
      return;
    }

    // Leave response events (for students)
    if (event?.type === 'leave_response') {
      if (!isHost && event.name === currentUserName) {
        playNotificationSound();
        if (event.approved) {
          setResponseMessage({ type: 'leave', approved: true });
        } else {
          setResponseMessage({ type: 'leave', approved: false });
        }
      }
      return;
    }

    // Share response events (for students)
    if (event?.type === 'share_response') {
      // Người điều hành khác đã duyệt/từ chối đúng yêu cầu này: bỏ thông báo của mình, tránh hai người cùng duyệt.
      if (isManager && isFromRoomManager(event, hostId) && event.targetIdentity && event.targetIdentity === shareRequestUserId) {
        setShareRequestName(null);
        setShareRequestUserId(null);
      }
      // Chỉ nhận phản hồi do host hoặc người điều hành gửi (danh tính LiveKit thật, VideoTab gắn senderIdentity/senderIsManager)
      // và dành cho chính mình (khớp theo user id).
      if (!isHost && isFromRoomManager(event, hostId) && isShareResponseForMe(event, { id: currentUserId, name: currentUserName })) {
        playNotificationSound();
        if (event.approved) {
          setResponseMessage({ type: 'share', approved: true });
        } else {
          setResponseMessage({ type: 'share', approved: false });
        }
      }
      return;
    }

    // Shared board events
    if (event?.type === 'shared_board_publish') {
      setSharedBoardPublished(true);
      if (!isHost) setShowSharedBoard(true);
      return;
    }
    if (event?.type === 'shared_board_unpublish') {
      setSharedBoardPublished(false);
      if (!isHost) setShowSharedBoard(false);
      return;
    }
    // Student drawing on their board
    if (event?.type === 'shared_board_student_draw' && isHost) {
      if (event.identity && event.elements) {
        setStudentBoards(prev => {
          const newMap = new Map(prev);
          newMap.set(event.identity, { elements: event.elements, files: event.files || {} });
          return newMap;
        });
      }
      return;
    }
    // Teacher drawing on student's board
    if (event?.type === 'shared_board_teacher_draw' && !isHost) {
      if (event.targetIdentity === currentUserId && event.elements) {
        setStudentBoards(prev => {
          const newMap = new Map(prev);
          newMap.set(currentUserId!, { elements: event.elements, files: event.files || {} });
          return newMap;
        });
      }
      return;
    }

    // Chat message events (real-time via LiveKit)
    if (event?.type === 'chat_message' && event.message) {
      // Forward to chat handler if registered
      if (chatMessageHandlerRef.current) {
        chatMessageHandlerRef.current(event.message);
      }
      // Ngăn chat đóng thì ChatTab không mount: báo tin mới bằng huy hiệu trên nút Chat.
      if (event.message.user_id !== currentUserId) noteIncomingChat();
      return;
    }

    // Exercise published events - only show to non-host (students)
    if (event?.type === 'exercise_published') {
      // Skip if sender is current user (host doesn't receive their own exercise)
      if (event.senderId === currentUserId) return;
      // Only show to students, not host
      if (!isHost && event.assignmentId) {
        setNotification({
          assignment_id: event.assignmentId,
          title: event.exerciseType === 'multiple_choice' ? 'Trắc nghiệm mới' : 'Bài tập mới',
        });
      }
      return;
    }
  }, [isHost, isManager, hostId, currentUserId, currentUserName, playNotificationSound, timerTotal, sessionId, handleRandomEvent, handleHandEvent, shareRequestUserId, participants, noteIncomingChat]);

  const handleWhiteboardBroadcasterReady = useCallback((broadcast: (event: any) => void) => {
    whiteboardBroadcastRef.current = broadcast;
  }, []);

  // Register chat message handler
  const handleChatMessageRegister = useCallback((handler: (msg: any) => void) => {
    chatMessageHandlerRef.current = handler;
  }, []);

  // Timer handlers
  const handleTimerStart = useCallback((duration: number) => {
    setTimerRunning(true);
    setTimerPaused(false);
    setTimerLeft(duration);
    setTimerTotal(duration);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimerLeft(t => {
        if (t <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    whiteboardBroadcastRef.current?.({ type: 'timer', action: 'start', duration, position: timerPosition });
  }, [timerPosition]);

  const handleTimerStop = useCallback(() => {
    setTimerRunning(false);
    setTimerPaused(false);
    setShowTimer(false);
    setTimerTotal(0);
    if (timerRef.current) clearInterval(timerRef.current);
    whiteboardBroadcastRef.current?.({ type: 'timer', action: 'stop' });
  }, []);

  const handleTimerPause = useCallback(() => {
    setTimerPaused(true);
    if (timerRef.current) clearInterval(timerRef.current);
    whiteboardBroadcastRef.current?.({ type: 'timer', action: 'pause' });
  }, []);

  const handleTimerResume = useCallback(() => {
    setTimerPaused(false);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimerLeft(t => {
        if (t <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    whiteboardBroadcastRef.current?.({ type: 'timer', action: 'resume' });
  }, []);

  const handleTimerRestart = useCallback(() => {
    setTimerPaused(false);
    setTimerLeft(timerTotal);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimerLeft(t => {
        if (t <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    whiteboardBroadcastRef.current?.({ type: 'timer', action: 'restart', duration: timerTotal });
  }, [timerTotal]);

  const handleTimerPositionChange = useCallback((pos: { x: number; y: number }) => {
    setTimerPosition(pos);
    whiteboardBroadcastRef.current?.({ type: 'timer', action: 'move', position: pos });
  }, []);

  const handleToggleTimer = useCallback(() => {
    if (showTimer) {
      handleTimerStop();
    } else {
      setShowTimer(true);
      whiteboardBroadcastRef.current?.({ type: 'timer', action: 'show', position: timerPosition });
    }
  }, [showTimer, timerPosition, handleTimerStop]);

  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => setNotification(null), 12000);
    return () => clearTimeout(timer);
  }, [notification]);

  const isOverlay = !!activeAssignment;
  const toggleSideTab = (tab: SideTab) => setSideTab((current) => (current === tab ? null : tab));
  const pendingAssignmentCount = assignmentList.filter((a) => !submittedAssignments.has(a.assignment_id)).length;

  const toolItems = buildToolItems({
    isHost,
    isManager,
    handRaisedCount: hand.queue.length,
    openPollCount: livePolls.polls.filter((p) => p.status === 'open').length,
    hasAssistant: !!hostId,
    sideTab,
    toggleSideTab,
    showWhiteboard,
    toggleWhiteboard: () => setShowWhiteboard((v) => !v),
    showSandbox,
    toggleSandbox: () => setShowSandbox((v) => !v),
    showExercises,
    toggleExercises: () => setShowExercises((v) => !v),
    showAssignmentList,
    toggleAssignmentList: () => setShowAssignmentList((v) => !v),
    pendingAssignmentCount,
    chatUnreadCount,
    showTimer,
    toggleTimer: handleToggleTimer,
    showRandom: randomPicker.show,
    toggleRandom: randomPicker.toggle,
    sharedBoardActive: showSharedBoard || sharedBoardPublished,
    openSharedBoard: () => setShowSharedBoard(true),
  });

  // Nội dung ngăn bên cho các tab do RoomClient sở hữu; tab "người tham gia" do VideoTab tự dựng (cần hook LiveKit).
  let sideContent: React.ReactNode = null;
  if (sideTab === 'chat') {
    sideContent = (
      <ChatTab
        sessionId={sessionId}
        onClose={() => setSideTab(null)}
        broadcast={whiteboardBroadcastRef.current || undefined}
        onChatMessage={handleChatMessageRegister}
      />
    );
  } else if (sideTab === 'ai') {
    // Live AI Q&A (AIZ Light) — hỏi đáp bám sát nội dung giáo viên đang giảng
    sideContent = (
      <LiveAiQaPanel
        key={sessionId}
        scope={{ session_id: sessionId }}
        onClose={() => setSideTab(null)}
        isManager={isManager}
        onAssignmentPublished={handleAiAssignmentPublished}
      />
    );
  }

  if (sideTab === 'pulse' && isManager) {
    sideContent = (
      <ClassPulsePanel
        sessionId={sessionId}
        store={classPulse.store}
        participants={participants}
        handQueue={hand.queue}
        canActOnHands={isHost}
        onCallOn={hand.callOn}
        onLowerHand={hand.lower}
        onClearHands={hand.clear}
        onClose={() => setSideTab(null)}
      />
    );
  }

  if (sideTab === 'poll' && isManager) {
    sideContent = <LivePollPanel sessionId={sessionId} polls={livePolls.polls} actions={livePolls} onClose={() => setSideTab(null)} />;
  }

  // Trợ giảng AI giữ mount suốt buổi cho giáo viên (chỉ ẩn khi ở tab khác): gỡ ra sẽ tắt micro chép lời, mất bản chép
  // và bộ hẹn 3 phút tạo câu hỏi.
  const assistantPanel =
    hostId && isHost ? (
      <div className="p-2">
        <StudyTeacherPanel
          key={sessionId}
          scope={{ session_id: sessionId }}
          live
          startedAt={sessionInfo.startedAt ?? null}
          participantNames={Object.fromEntries(participants.map((p) => [p.identity, p.name]))}
          micTrack={localMic.track}
          micMuted={localMic.muted}
          serverNotesOn={serverNotesOn}
          roomName={livekitRoomName}
          onRecordingChange={setBrowserNotesOn}
        />
      </div>
    ) : null;

  // Bảng vẽ phủ đúng vùng video: ngăn bên và thanh công cụ nằm ngoài nên không cần tính lề thủ công.
  const whiteboardOverlay = showWhiteboard ? (
    <WhiteboardTab
      sessionId={sessionId}
      remoteWhiteboardEvent={remoteWhiteboardEvent}
      isHost={isManager}
      whiteboardShared={whiteboardShared}
      whiteboardPublished={whiteboardPublished}
      onClose={() => setShowWhiteboard(false)}
      onBroadcast={(event) => whiteboardBroadcastRef.current?.(event)}
      onToggleLock={handleToggleWhiteboardLock}
      currentUserId={currentUserId || ''}
      currentUserName={currentUserName}
    />
  ) : null;

  return (
    <div className="dark rl-root">
      {/* I3 (review vòng 2 web PR #18): fetch host_id lỗi trước đây chỉ
          console.error rồi âm thầm chặn hết thao tác gate/duyệt — giờ báo rõ
          cho người dùng. hostId vẫn giữ null (fail closed: chặn duyệt
          chia sẻ màn hình, vứt nét vẽ non-host) vì không xác định được host
          thì không thể xác thực các thao tác đó an toàn. */}
      {detailError && (
        <div className="rl-notice" role="alert">
          {hostId
            ? 'Không tải được thông tin buổi học (tiêu đề, trạng thái bảng vẽ).'
            : 'Không thể xác định giáo viên của buổi học. Một số chức năng (duyệt chia sẻ màn hình, bảng vẽ) có thể không hoạt động.'}{' '}
          <Button
            type="button"
            variant="ghost"
            className="rl-notice-action h-auto rounded px-2 py-0.5 text-[length:inherit] font-semibold hover:bg-transparent hover:text-current"
            onClick={() => setDetailReloadKey((k) => k + 1)}
          >
            Thử lại
          </Button>
        </div>
      )}

      <div className="rl-main">
        {/* Không đổi key khi thu nhỏ: đổi key sẽ dựng lại LiveKitRoom (kết nối lại cuộc gọi) và gỡ bảng vẽ, trợ giảng. */}
        <div className={isOverlay ? 'rl-pip' : 'rl-live'}>
          <VideoTab
            sessionId={sessionId}
            token={token}
            serverUrl={serverUrl}
            onAssignmentReceived={handleAssignmentReceived}
            onWhiteboardEvent={handleWhiteboardEvent}
            onWhiteboardBroadcasterReady={handleWhiteboardBroadcasterReady}
            onParticipantsChange={setParticipants}
            onParticipantLeft={(p) => {
              if (isHost) {
                setParticipantLeftName(p.name);
                setTimeout(() => setParticipantLeftName(null), 4000);
              }
            }}
            onLeave={handleLeave}
            onSessionEnded={handleSessionEnded}
            onEndSession={handleEndSession}
            onKicked={handleKicked}
            pip={isOverlay}
            isHost={isHost}
            canManage={isManager}
            onToggleWhiteboardLock={handleToggleWhiteboardLock}
            hostId={hostId || undefined}
            currentUserName={currentUserName}
            currentUserId={currentUserId || undefined}
            whiteboardLocked={!whiteboardPublished}
            header={sessionInfo}
            sideTab={sideTab}
            onSideTabChange={setSideTab}
            sideContent={sideContent}
            assistantPanel={assistantPanel}
            stageOverlay={whiteboardOverlay}
            handRaised={hand.myRaised}
            handPosition={hand.myPosition}
            onToggleHand={hand.toggleMyHand}
            onPulsePacket={classPulse.handlePacket}
            onPulsePublisherReady={classPulse.setPublisher}
            onLivePollPacket={livePolls.handlePacket}
            onLivePollReconnected={livePolls.refresh}
            onLocalMicChange={setLocalMic}
            onAiNotesChange={setServerNotesOn}
            toolRail={
              <RoomToolRail items={toolItems}>
                {/* Ghi hình thật (contract C3): nút start/stop chỉ host thấy, danh sách bản ghi mọi người trong phòng xem được. */}
                <RecordingControls sessionId={sessionId} canManage={canManageRecording} />
                {!isManager && <AttentionPrivacyPopover />}
              </RoomToolRail>
            }
          />
        </div>

        {(serverNotesOn || browserNotesOn) && (
          <div className="absolute left-1/2 top-2 z-[80] -translate-x-1/2">
            <AiNotesBadge />
          </div>
        )}
        {/* Điểm danh chú ý + quiz can thiệp 2 phút (chỉ học sinh); modal căn giữa vùng video */}
        {showStudentAttention({ hostId, isManager, hasActiveAssignment: !!activeAssignment }) && (
          <StudentAttentionLayer sessionId={sessionId} startedAt={sessionInfo.startedAt ?? null} publishPulse={classPulse.publishPulse} />
        )}

        {/* Sandbox - floating panel */}
        {showSandbox && (
          <SandboxTab sessionId={sessionId} onClose={() => setShowSandbox(false)} />
        )}

        {/* Timer Modal */}
        {showTimer && !timerMinimized && (
          <TimerModal
            isHost={isHost}
            timeLeft={timerLeft}
            totalTime={timerTotal}
            isRunning={timerRunning}
            isPaused={timerPaused}
            position={timerPosition}
            onStart={handleTimerStart}
            onPause={handleTimerPause}
            onResume={handleTimerResume}
            onStop={handleTimerStop}
            onRestart={handleTimerRestart}
            zIndex={panelZIndex.timer}
            onFocus={() => bringToFront('timer')}
            onClose={() => {
              if (isHost) {
                handleTimerStop();
                whiteboardBroadcastRef.current?.({ type: 'timer', action: 'hide' });
              }
              setShowTimer(false);
              setTimerMinimized(false);
            }}
            onMinimize={() => setTimerMinimized(true)}
            onPositionChange={isHost ? handleTimerPositionChange : undefined}
          />
        )}

        {/* Minimized Timer */}
        {showTimer && timerMinimized && (
          <MinimizedTimer
            timeLeft={timerLeft}
            onClick={() => setTimerMinimized(false)}
          />
        )}

        {/* Random Picker Modal */}
        {randomPicker.show && (
          <RandomPickerModal
            {...randomPicker.modalProps}
            zIndex={panelZIndex.randomPicker}
            onFocus={() => bringToFront('randomPicker')}
          />
        )}
      </div>

      {/* Notification toast */}
      {notification && (
        <AssignmentNotificationToast title={notification.title} onOpen={handleOpenAssignment} onDismiss={() => setNotification(null)} />
      )}

      {/* Câu hỏi nhanh cho học sinh: thẻ nổi không chặn video */}
      {!isManager && <LivePollStudentCard polls={livePolls.polls} votingId={livePolls.votingId} onVote={livePolls.vote} />}

      {/* Exercise panel */}
      {showExercises && isHost && (
        <ExercisePanel
          sessionId={sessionId}
          hostId={hostId!}
          onClose={() => setShowExercises(false)}
          onBroadcast={(event) => whiteboardBroadcastRef.current?.(event)}
          currentUserId={currentUserId || ''}
          refreshKey={exerciseRefreshKey}
          zIndex={panelZIndex.exercises}
          onFocus={() => bringToFront('exercises')}
        />
      )}

      {/* Student Assignment List */}
      {showAssignmentList && !isHost && (
        <StudentAssignmentListModal
          assignments={assignmentList}
          submittedIds={submittedAssignments}
          onClose={() => setShowAssignmentList(false)}
          onOpen={(assignment) => {
            setActiveAssignment(assignment);
            setShowAssignmentList(false);
          }}
        />
      )}

      {/* Assignment work overlay */}
      {activeAssignment && currentUserId && (
        <AssignmentWorkOverlay
          assignmentId={activeAssignment.assignment_id}
          title={activeAssignment.title}
          userId={currentUserId}
          isHost={isHost}
          onClose={(wasSubmitted?: boolean) => {
            if (wasSubmitted) {
              setSubmittedAssignments(prev => new Set([...Array.from(prev), activeAssignment.assignment_id]));
            }
            setActiveAssignment(null);
          }}
        />
      )}

      {/* Hand raised notification (for host) */}
      {hand.lastRaised && isHost && (
        <HandRaisedNotification name={hand.lastRaised.name} onClose={hand.dismissLastRaised} />
      )}

      {/* Participant left notification (for host) */}
      {participantLeftName && isHost && (
        <div
          style={{
            position: 'fixed',
            top: '80px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'hsl(var(--card))',
            color: 'hsl(var(--foreground))',
            borderRadius: '12px',
            padding: '12px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            boxShadow: 'var(--shadow-overlay)',
            border: '1px solid hsl(var(--border))',
            zIndex: 1000,
            animation: 'slideDown 0.3s ease',
          }}
        >
          <style>{`
            @keyframes slideDown {
              from { opacity: 0; transform: translateX(-50%) translateY(-20px); }
              to { opacity: 1; transform: translateX(-50%) translateY(0); }
            }
          `}</style>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            background: 'rgba(248,113,113,0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: '#fff' }}>
              {participantLeftName}
            </div>
            <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.5)' }}>
              đã rời khỏi phòng
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Đóng thông báo"
            onClick={() => setParticipantLeftName(null)}
            className="ml-2 h-6 w-6 rounded text-white/40 hover:bg-transparent hover:text-white/70"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </Button>
        </div>
      )}

      {leaveRequestName && isHost && (
        <LeaveRequestNotification
          name={leaveRequestName}
          onClose={() => {
            // Closing notification = rejection
            whiteboardBroadcastRef.current?.({ type: 'leave_response', name: leaveRequestName, approved: false });
            setLeaveRequestName(null);
          }}
          onApprove={() => {
            whiteboardBroadcastRef.current?.({ type: 'leave_response', name: leaveRequestName, approved: true });
            setLeaveRequestName(null);
          }}
          onReject={() => {
            whiteboardBroadcastRef.current?.({ type: 'leave_response', name: leaveRequestName, approved: false });
            setLeaveRequestName(null);
          }}
        />
      )}

      {shareRequestName && isManager && (
        <ShareRequestNotification
          name={shareRequestName}
          approving={approvingShare}
          onClose={() => {
            // Closing notification = rejection — chưa từng gọi screenshare/start
            // nên không cần thu quyền, chỉ cần báo học sinh bị từ chối.
            whiteboardBroadcastRef.current?.({ type: 'share_response', name: shareRequestName, targetIdentity: shareRequestUserId, approved: false });
            setShareRequestName(null);
            setShareRequestUserId(null);
          }}
          onApprove={async () => {
            // PR #18 (re-review backend #59): trước đây web CHỈ gửi
            // share_response qua data channel — không hề gọi
            // POST /livestream/:id/screenshare/start. Từ #59, học sinh có
            // CanPublish=false mặc định nên "duyệt" xong vẫn bị LiveKit từ
            // chối publish. Phải gọi API cấp quyền THẬT trước, đợi 200 rồi
            // mới báo học sinh — nếu không, chỉ dàn xếp lại UX trên một
            // luồng vẫn còn 403 ở tầng thật.
            if (!shareRequestUserId) {
              // Không có user_id thật (client cũ chưa gửi kèm, hoặc payload
              // hỏng) — không thể gọi đúng target, từ chối an toàn thay vì
              // gọi API với target rỗng (sẽ tự cấp cho actor = host, sai đối
              // tượng).
              whiteboardBroadcastRef.current?.({ type: 'share_response', name: shareRequestName, targetIdentity: shareRequestUserId, approved: false });
              setShareRequestName(null);
              setShareRequestUserId(null);
              window.alert('Không xác định được người xin chia sẻ (thiếu user_id) — đã từ chối. Học sinh nên tắt/mở lại yêu cầu.');
              return;
            }

            setApprovingShare(true);
            try {
              await api.post(`/livestream/${sessionId}/screenshare/start`, {
                action: 'start',
                user_id: shareRequestUserId,
              });
              whiteboardBroadcastRef.current?.({ type: 'share_response', name: shareRequestName, targetIdentity: shareRequestUserId, approved: true });
            } catch (err) {
              whiteboardBroadcastRef.current?.({ type: 'share_response', name: shareRequestName, targetIdentity: shareRequestUserId, approved: false });
              if (err instanceof MeetApiError && err.status === 403) {
                window.alert('Bạn không có quyền duyệt chia sẻ màn hình trong phiên này.');
              } else if (err instanceof MeetApiError && err.bodyCode === 'SCREEN_SHARE_DISABLED') {
                window.alert('Bạn đang tắt chia sẻ màn hình của học viên. Bật lại để duyệt yêu cầu.');
              } else {
                window.alert('Không cấp được quyền chia sẻ màn hình. Vui lòng thử lại.');
              }
            } finally {
              setApprovingShare(false);
              setShareRequestName(null);
              setShareRequestUserId(null);
            }
          }}
          onReject={() => {
            whiteboardBroadcastRef.current?.({ type: 'share_response', name: shareRequestName, targetIdentity: shareRequestUserId, approved: false });
            setShareRequestName(null);
            setShareRequestUserId(null);
          }}
        />
      )}

      {/* Response notification (for students) */}
      {responseMessage && !isHost && (
        <ResponseNotification
          type={responseMessage.type}
          approved={responseMessage.approved}
          onClose={() => setResponseMessage(null)}
        />
      )}

      {/* Shared Board Panel */}
      {showSharedBoard && (
        <SharedBoardPanel
          isHost={isHost}
          participants={participants}
          isPublished={sharedBoardPublished}
          onPublishChange={handleSharedBoardPublishChange}
          onClose={() => setShowSharedBoard(false)}
          onBroadcast={(event) => whiteboardBroadcastRef.current?.(event)}
          currentUserName={currentUserName}
          currentUserIdentity={currentUserId || undefined}
          studentBoards={studentBoards}
          onStudentBoardUpdate={handleStudentBoardUpdate}
          zIndex={panelZIndex.sharedBoard}
          onFocus={() => bringToFront('sharedBoard')}
        />
      )}

      {/* Mini board for students when published */}
      {!isHost && sharedBoardPublished && !showSharedBoard && currentUserId && (
        <StudentMiniBoard
          data={studentBoards.get(currentUserId) || { elements: [] }}
          isPublished={sharedBoardPublished}
          onDataChange={(data) => {
            handleStudentBoardUpdate(currentUserId, data);
            whiteboardBroadcastRef.current?.({
              type: 'shared_board_student_draw',
              identity: currentUserId,
              name: currentUserName,
              elements: data.elements,
              files: data.files,
            });
          }}
          onClose={() => {}}
        />
      )}

      {/* Animation keyframes */}
      <style>{`
        @keyframes pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.02); }
        }
        @keyframes scaleIn {
          from { opacity: 0; transform: translate(-50%, -50%) scale(0.9); }
          to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateX(-50%) translateY(-20px); }
          to { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>
    </div>
  );
}
