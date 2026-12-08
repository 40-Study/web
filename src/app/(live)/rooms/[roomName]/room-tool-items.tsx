import {
  Activity,
  BarChart3,
  Bot,
  ClipboardCheck,
  Code,
  FileText,
  LayoutPanelLeft,
  MessageSquare,
  PencilRuler,
  Shuffle,
  Sparkles,
  Timer,
} from "lucide-react";
import type { ReactNode } from "react";

/** Các tab của ngăn bên cạnh video; chỉ một tab mở tại một thời điểm. */
export type SideTab = "chat" | "ai" | "assistant" | "participants" | "pulse" | "poll";

export interface ToolItem {
  id: string;
  /** Nhãn ngắn hiện ngay dưới biểu tượng. */
  label: string;
  /** Tên đầy đủ cho tooltip và trình đọc màn hình. */
  title: string;
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  badge?: number;
  show: boolean;
}

export interface ToolItemInput {
  isHost: boolean;
  /** Người điều hành (host, đồng giảng viên, trợ giảng) xem được "Nhịp lớp". Thiếu thì chỉ host. */
  isManager?: boolean;
  /** Số học sinh đang giơ tay: hiện làm huy hiệu trên nút "Nhịp lớp". */
  handRaisedCount?: number;
  /** Số câu hỏi nhanh đang mở: huy hiệu trên nút "Câu hỏi nhanh" của người điều hành. */
  openPollCount?: number;
  /** Trợ giảng AI chỉ có khi đã biết chắc người dùng là giáo viên của buổi. */
  hasAssistant: boolean;
  sideTab: SideTab | null;
  toggleSideTab: (tab: SideTab) => void;
  showWhiteboard: boolean;
  toggleWhiteboard: () => void;
  showSandbox: boolean;
  toggleSandbox: () => void;
  showExercises: boolean;
  toggleExercises: () => void;
  showAssignmentList: boolean;
  toggleAssignmentList: () => void;
  pendingAssignmentCount: number;
  /** Tin chat của người khác tới lúc ngăn chat đóng; 0 thì không hiện huy hiệu. */
  chatUnreadCount?: number;
  showTimer: boolean;
  toggleTimer: () => void;
  showRandom: boolean;
  toggleRandom: () => void;
  sharedBoardActive: boolean;
  openSharedBoard: () => void;
}

const ICON_SIZE = 20;

/** Danh sách công cụ của thanh bên phải; vai trò quyết định công cụ nào hiện (`show`). */
export function buildToolItems(s: ToolItemInput): ToolItem[] {
  return [
    { id: "whiteboard", label: "Bảng vẽ", title: "Bảng vẽ", active: s.showWhiteboard, onClick: s.toggleWhiteboard, icon: <PencilRuler size={ICON_SIZE} aria-hidden="true" />, show: true },
    { id: "chat", label: "Chat", title: "Chat lớp học", active: s.sideTab === "chat", onClick: () => s.toggleSideTab("chat"), icon: <MessageSquare size={ICON_SIZE} aria-hidden="true" />, badge: s.chatUnreadCount && s.chatUnreadCount > 0 ? s.chatUnreadCount : undefined, show: true },
    { id: "aiQa", label: "Hỏi AI", title: "Hỏi AI về bài giảng", active: s.sideTab === "ai", onClick: () => s.toggleSideTab("ai"), icon: <Sparkles size={ICON_SIZE} aria-hidden="true" />, show: true },
    { id: "classPulse", label: "Nhịp lớp", title: "Nhịp lớp: chú ý và giơ tay", active: s.sideTab === "pulse", onClick: () => s.toggleSideTab("pulse"), icon: <Activity size={ICON_SIZE} aria-hidden="true" />, badge: s.handRaisedCount && s.handRaisedCount > 0 ? s.handRaisedCount : undefined, show: s.isManager ?? s.isHost },
    { id: "quickPoll", label: "Câu hỏi", title: "Câu hỏi nhanh", active: s.sideTab === "poll", onClick: () => s.toggleSideTab("poll"), icon: <BarChart3 size={ICON_SIZE} aria-hidden="true" />, badge: s.openPollCount && s.openPollCount > 0 ? s.openPollCount : undefined, show: s.isManager ?? s.isHost },
    { id: "assistant", label: "Trợ giảng", title: "Trợ giảng AI", active: s.sideTab === "assistant", onClick: () => s.toggleSideTab("assistant"), icon: <Bot size={ICON_SIZE} aria-hidden="true" />, show: s.isHost && s.hasAssistant },
    { id: "sandbox", label: "Code", title: "Trình soạn code", active: s.showSandbox, onClick: s.toggleSandbox, icon: <Code size={ICON_SIZE} aria-hidden="true" />, show: true },
    { id: "exercises", label: "Bài tập", title: "Giao bài tập", active: s.showExercises, onClick: s.toggleExercises, icon: <FileText size={ICON_SIZE} aria-hidden="true" />, show: s.isHost },
    {
      id: "myAssignments",
      label: "Bài tập",
      title: "Bài tập của tôi",
      active: s.showAssignmentList,
      onClick: s.toggleAssignmentList,
      badge: s.pendingAssignmentCount > 0 ? s.pendingAssignmentCount : undefined,
      icon: <ClipboardCheck size={ICON_SIZE} aria-hidden="true" />,
      show: !s.isHost,
    },
    { id: "timer", label: "Bấm giờ", title: "Bấm giờ", active: s.showTimer, onClick: s.toggleTimer, icon: <Timer size={ICON_SIZE} aria-hidden="true" />, show: s.isHost },
    { id: "random", label: "Quay tên", title: "Quay tên ngẫu nhiên", active: s.showRandom, onClick: s.toggleRandom, icon: <Shuffle size={ICON_SIZE} aria-hidden="true" />, show: s.isHost },
    { id: "sharedBoard", label: "Ghi chú", title: "Bảng ghi chú chung", active: s.sharedBoardActive, onClick: s.openSharedBoard, icon: <LayoutPanelLeft size={ICON_SIZE} aria-hidden="true" />, show: true },
  ];
}
