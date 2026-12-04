/**
 * Mô hình "pha" cho phần suy luận của AI: gom các bước có thật (SSE `thinking` của chat, `ai_studio.thinking` của Studio)
 * thành vài pha thu gọn được, kiểu "Đã suy luận trong 2s" / "Đã kiểm tra 4 nguồn dữ liệu". Không tạo bước giả: pha nào
 * không có bước thật thì không xuất hiện.
 */
import type { ThinkingStep as StudioThinkingStep } from "@/lib/open-design/project";
import {
  agentDisplayName,
  formatThinkingDuration,
  stepDisplayDetail,
  stepDisplayTitle,
  type ChatThinkingStep,
  type ChatThinkingTodo,
} from "./chat-thinking";

export type PhaseKind = "reasoning" | "sources" | "plan" | "draft" | "verify";
export type PhaseStepStatus = "running" | "completed" | "failed" | "waiting" | "stopped";
export type PhaseStepIcon =
  | "reason"
  | "tool"
  | "agent"
  | "context"
  | "todo"
  | "draft"
  | "verify"
  | "artifact"
  | "save"
  | "compact"
  | "error"
  | "wait";

export interface PhaseStep {
  id: string;
  icon: PhaseStepIcon;
  title: string;
  detail?: string;
  status: PhaseStepStatus;
  latencyMs?: number;
  /** Tên hiển thị của agent con (không phải mã kỹ thuật). */
  agent?: string;
  todos?: ChatThinkingTodo[];
  /** Dòng suy nghĩ nguyên văn của Studio. */
  reasoningText?: string;
  /** Kết quả công cụ của Studio, mở bằng nút "Xem kết quả tool". */
  output?: string;
  /** Có thật hay không: bước chỉ ghi nhận lỗi, không đổi nhãn pha. */
  isError?: boolean;
  /** Số bước giống hệt nhau liên tiếp đã gộp vào bước này (từ 2 trở lên mới có). */
  repeat?: number;
}

export interface ThinkingPhase {
  kind: PhaseKind;
  steps: PhaseStep[];
  running: boolean;
  /** Tổng độ trễ các bước của pha; 0 khi backend không báo. */
  durationMs: number;
}

const normalizeStatus = (status: string): PhaseStepStatus =>
  status === "running" || status === "failed" || status === "waiting" || status === "stopped" ? status : "completed";

function chatGroup(step: ChatThinkingStep): PhaseKind {
  if (step.kind === "tool") return "sources";
  if (step.kind === "todo") return "plan";
  if (step.phase === "drafting" || step.phase === "forced_finish") return "draft";
  if (step.phase === "verifying" || step.phase === "validating") return "verify";
  return "reasoning";
}

function chatIcon(step: ChatThinkingStep): PhaseStepIcon {
  if (step.status === "failed" || step.kind === "error") return "error";
  if (step.status === "waiting" || step.kind === "ask_user") return "wait";
  if (step.kind === "todo") return "todo";
  if (step.kind === "tool") return step.tool?.endsWith("_agent") ? "agent" : "tool";
  switch (step.phase) {
    case "context":
      return "context";
    case "planning":
      return "todo";
    case "drafting":
    case "forced_finish":
      return "draft";
    case "verifying":
    case "validating":
      return "verify";
    case "compaction":
      return "compact";
    default:
      return "reason";
  }
}

function toChatPhaseStep(step: ChatThinkingStep): PhaseStep {
  return {
    id: step.id,
    icon: chatIcon(step),
    title: stepDisplayTitle(step),
    detail: stepDisplayDetail(step) || undefined,
    status: normalizeStatus(step.status),
    latencyMs: step.latencyMs,
    agent: step.agent ? agentDisplayName(step.agent) : undefined,
    todos: step.todos,
    isError: step.kind === "error",
  };
}

const STUDIO_SOURCE_TOOLS = new Set(["list_teaching_context", "read_lesson"]);

function studioGroup(step: StudioThinkingStep): PhaseKind {
  if (step.event_type === "reasoning") return "reasoning";
  if (step.event_type === "artifact" || step.event_type === "save_suggestion") return "draft";
  if (step.tool === "submit_artifact") return "verify";
  if (step.event_type === "tool") return "sources";
  if (step.phase === "drafting") return "draft";
  return "reasoning";
}

function studioIcon(step: StudioThinkingStep): PhaseStepIcon {
  if (step.event_type === "error") return "error";
  if (step.event_type === "reasoning") return "reason";
  if (step.event_type === "artifact") return "artifact";
  if (step.event_type === "save_suggestion") return "save";
  if (step.tool && STUDIO_SOURCE_TOOLS.has(step.tool)) return "context";
  if (step.tool === "submit_artifact") return "verify";
  if (step.event_type === "tool") return "tool";
  return step.phase === "drafting" ? "draft" : "reason";
}

/** Tên bước hiện cho giáo viên: không bao giờ là tên kỹ thuật (lịch sử cũ còn lưu "Dùng công cụ <tên>"). */
export function studioStepTitle(step: Pick<StudioThinkingStep, "title">) {
  const title = (step.title ?? "").trim();
  return !title || /^Dùng công cụ(\s|$)/.test(title) || /^[a-z0-9]+(_[a-z0-9]+)+$/.test(title) ? "Đang xử lý" : title;
}

/** Chi tiết của bước; mã nội bộ của engine còn lưu trong lịch sử cũ ("max_correction_turns") thì không hiện. */
export function studioStepDetail(step: Pick<StudioThinkingStep, "detail">) {
  const detail = (step.detail ?? "").trim();
  return /^[a-z0-9]+([_,][a-z0-9]+)+$/.test(detail) ? "" : detail;
}

function toStudioPhaseStep(step: StudioThinkingStep): PhaseStep {
  return {
    id: step.event_id,
    icon: studioIcon(step),
    title: studioStepTitle(step),
    detail: studioStepDetail(step) || undefined,
    status: normalizeStatus(step.status),
    latencyMs: step.latency_ms,
    reasoningText: step.event_type === "reasoning" ? step.text : undefined,
    output: step.event_type === "tool" ? step.output : undefined,
    isError: step.event_type === "error",
  };
}

/** Hai bước liên tiếp hiện y hệt nhau (cùng biểu tượng, tên, chi tiết, trạng thái, không kèm nội dung mở rộng). */
function isRepeatOf(prev: PhaseStep, next: PhaseStep): boolean {
  const plain = (s: PhaseStep) => !s.reasoningText && !s.output && !(s.todos && s.todos.length > 0);
  return (
    plain(prev) &&
    plain(next) &&
    prev.icon === next.icon &&
    prev.title === next.title &&
    prev.detail === next.detail &&
    prev.status === next.status &&
    prev.agent === next.agent &&
    !prev.isError &&
    !next.isError
  );
}

/**
 * Gom bước theo nhóm, mỗi nhóm một pha, theo thứ tự nhóm xuất hiện lần đầu. Bước lỗi không thuộc nhóm nào: nối vào
 * pha đang có trước đó (hoặc "reasoning" nếu chưa có pha nào).
 */
function groupSteps<T>(items: T[], groupOf: (item: T) => PhaseKind, toStep: (item: T) => PhaseStep): ThinkingPhase[] {
  const phases: ThinkingPhase[] = [];
  for (const item of items) {
    const step = toStep(item);
    let kind = groupOf(item);
    if (step.isError && phases.length > 0) kind = phases[phases.length - 1].kind;
    let phase = phases.find((p) => p.kind === kind);
    if (!phase) {
      phase = { kind, steps: [], running: false, durationMs: 0 };
      phases.push(phase);
    }
    const last = phase.steps[phase.steps.length - 1];
    if (last && isRepeatOf(last, step)) {
      last.repeat = (last.repeat ?? 1) + 1;
      last.latencyMs = (last.latencyMs ?? 0) + (step.latencyMs ?? 0) || undefined;
    } else {
      phase.steps.push(step);
    }
  }
  for (const phase of phases) {
    phase.running = phase.steps.some((s) => s.status === "running");
    phase.durationMs = phase.steps.reduce((sum, s) => sum + (s.latencyMs ?? 0), 0);
  }
  return phases;
}

export const phasesFromChatSteps = (steps: ChatThinkingStep[]) => groupSteps(steps, chatGroup, toChatPhaseStep);
export const phasesFromStudioSteps = (steps: StudioThinkingStep[]) =>
  groupSteps(steps, studioGroup, toStudioPhaseStep);

/**
 * Nhãn của pha. `fallbackMs`: tổng thời gian cả lượt (đo phía client), dùng cho pha suy luận khi backend không báo độ
 * trễ từng bước. Lịch sử khôi phục không biết thời gian thì `fallbackMs` là 0 và nhãn không kèm số giây.
 */
export function phaseLabel(phase: ThinkingPhase, opts: { fallbackMs?: number } = {}): string {
  const todoDone = phase.steps.flatMap((s) => s.todos ?? []).filter((t) => t.status === "completed").length;
  const todoTotal = phase.steps.flatMap((s) => s.todos ?? []).length;
  switch (phase.kind) {
    case "reasoning": {
      if (phase.running) return "Đang suy luận…";
      const ms = phase.durationMs || (opts.fallbackMs ?? 0);
      const text = formatThinkingDuration(ms);
      return text ? `Đã suy luận trong ${text}` : "Đã suy luận";
    }
    case "sources": {
      if (phase.running) return "Đang kiểm tra nguồn dữ liệu…";
      const count = sourceCount(phase);
      if (count > 0) return `Đã kiểm tra ${count} nguồn dữ liệu`;
      // Không có lần đọc dữ liệu nào thành công: đừng báo "0 nguồn"; bước lỗi vẫn hiện trong danh sách.
      return phase.steps.some((s) => s.status === "failed") ? "Chưa đọc được nguồn dữ liệu" : "Đã giao cho trợ lý chuyên trách";
    }
    case "plan":
      return todoTotal > 0 ? `Kế hoạch thực hiện · ${todoDone}/${todoTotal} việc` : "Kế hoạch thực hiện";
    case "draft":
      return phase.running ? "Đang soạn nội dung…" : "Đã soạn nội dung";
    case "verify":
      return phase.running ? "Đang kiểm tra kết quả…" : "Đã kiểm tra kết quả";
  }
}

/** Số lần đọc dữ liệu thành công của pha: bỏ cuộc gọi trợ lý con và bước lỗi (bước đã gộp tính theo số lần lặp). */
export function sourceCount(phase: ThinkingPhase): number {
  return phase.steps
    .filter((s) => s.status === "completed" && s.icon !== "agent" && !s.isError)
    .reduce((sum, s) => sum + (s.repeat ?? 1), 0);
}

/** Pha đang mở khi lượt còn chạy: pha có bước đang chạy gần nhất, không có thì pha cuối. */
export function activePhaseKind(phases: ThinkingPhase[]): PhaseKind | null {
  const running = [...phases].reverse().find((p) => p.running);
  return (running ?? phases[phases.length - 1])?.kind ?? null;
}
