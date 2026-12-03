/**
 * Mô hình tiến trình suy nghĩ của AI chat (lấy cảm hứng từ ThinkingProcess / AgentThinkingSummary của AIZ).
 * Backend stream realtime các sự kiện `thinking`, `tool`, `todo`, `ask_user`, `error` qua SSE trước câu trả lời cuối.
 */

export interface ChatThinkingTodo {
  id?: string;
  content: string;
  status: string;
}

/** Payload JSON do backend gửi trong trường `thinking` của SSE event `/api/ai/chat/stream`. */
export interface ChatThinkingEvent {
  id: string;
  kind: "thinking" | "tool" | "todo" | "ask_user" | "done" | "error" | string;
  phase?: string;
  status: "running" | "completed" | "failed" | "waiting" | "stopped" | string;
  title: string;
  detail?: string;
  tool?: string;
  agent?: string;
  call_id?: string;
  latency_ms?: number;
  todos?: ChatThinkingTodo[];
}

export interface ChatThinkingStep {
  id: string;
  kind: string;
  phase?: string;
  status: string;
  title: string;
  detail?: string;
  tool?: string;
  agent?: string;
  callId?: string;
  latencyMs?: number;
  todos?: ChatThinkingTodo[];
  startedAt?: number;
  completedAt?: number;
}

const AGENT_LABELS: Record<string, string> = {
  root_edu: "Điều phối AI",
  tutor: "Trợ giảng",
  coach: "Cố vấn học tập",
  studio: "Soạn học liệu",
  study_assist: "Trợ lý ôn tập",
  portfolio: "Hồ sơ học tập",
};

export function agentDisplayName(agent?: string): string {
  if (!agent) return "";
  // Agent chưa có nhãn: dùng tên chung, không hiện mã kỹ thuật.
  return AGENT_LABELS[agent] ?? "Trợ lý AI";
}

/**
 * Nhãn tiếng Việt cho các công cụ truy vấn nền tảng. Backend đã gửi `title` thân thiện cho công cụ nó biết; bảng này
 * phủ các công cụ mới để timeline không bao giờ phải hiện tên kỹ thuật.
 */
const TOOL_LABELS: Record<string, string> = {
  get_my_schedule: "Tra cứu lịch của bạn",
  get_my_recent_learning: "Xem các buổi học gần đây của bạn",
  get_my_assignments: "Tra cứu bài tập của bạn",
  get_my_grades: "Tra cứu điểm số của bạn",
  list_my_children: "Xem danh sách con đã liên kết",
  get_child_overview: "Xem tổng quan học tập của con",
  get_child_schedule: "Tra cứu lịch học của con",
  get_child_recent_learning: "Xem các buổi học gần đây của con",
  get_child_grades: "Tra cứu điểm số của con",
  get_child_attendance: "Tra cứu chuyên cần của con",
  get_child_assignments: "Tra cứu bài tập của con",
  search_courses: "Tìm khoá học phù hợp",
  get_course_overview: "Xem thông tin khoá học",
  get_lesson_content: "Đọc nội dung bài học",
  get_teacher_profile: "Xem hồ sơ giáo viên",
  get_my_classes: "Xem các lớp bạn phụ trách",
  get_class_insights: "Phân tích tình hình lớp học",
  propose_action: "Chuẩn bị đề xuất hành động",
};

export const GENERIC_TOOL_LABEL = "Tra cứu thông tin";

/** Chuỗi trông như tên kỹ thuật (snake_case / có dấu chấm, không dấu cách): `get_child_grades`, `mcp.search`. */
const looksLikeIdentifier = (text: string) => /[a-z0-9]+[_.][a-z0-9_.]+/i.test(text);

/**
 * Tiêu đề hiển thị của một bước. Bước công cụ: ưu tiên nhãn trong bảng; nếu backend gửi tiêu đề còn lẫn tên kỹ thuật
 * (mặc định "Dùng công cụ <tên>" cho công cụ nó chưa biết) thì thay bằng câu chung, không bao giờ lộ tên công cụ.
 */
export function stepDisplayTitle(step: Pick<ChatThinkingStep, "kind" | "title" | "tool">): string {
  if (step.kind !== "tool") return step.title;
  const tool = step.tool?.trim() ?? "";
  if (tool && TOOL_LABELS[tool]) return TOOL_LABELS[tool];
  const title = step.title?.trim() ?? "";
  if (!title || (tool && title.includes(tool)) || looksLikeIdentifier(title)) return GENERIC_TOOL_LABEL;
  return title;
}

/** Dòng mô tả của một bước; bỏ khi chỉ là mã kỹ thuật (vd. `stage` của sự kiện lỗi: "tool_dispatch"). */
export function stepDisplayDetail(step: Pick<ChatThinkingStep, "detail">): string {
  const detail = step.detail?.trim() ?? "";
  return /^[a-z0-9]+([_.:-][a-z0-9]+)*$/i.test(detail) ? "" : detail;
}

export function formatThinkingDuration(ms?: number): string {
  if (!ms || ms < 100) return "";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) {
    return `${seconds.toFixed(1).replace(".", ",")} giây`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return rem > 0 ? `${mins} phút ${rem} giây` : `${mins} phút`;
}

export function formatLatencyCompact(ms?: number): string {
  if (!ms || ms <= 0) return "";
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Hợp nhất một sự kiện thinking mới vào timeline hiện tại:
 * - `tool`: ghép theo `call_id` / `id` để `tool_start` chuyển mượt sang `tool_end` kèm latency.
 * - `todo`: cập nhật danh sách kế hoạch mới nhất tại chỗ.
 * - `thinking`: tự đánh dấu bước suy nghĩ trước đó cùng làn agent là `completed` rồi nối bước mới.
 */
export function mergeThinkingStep(
  prev: ChatThinkingStep[],
  incoming: ChatThinkingEvent,
  now = Date.now()
): ChatThinkingStep[] {
  const next = prev.map((step) => ({ ...step }));
  const agent = incoming.agent || "";

  if (incoming.kind === "tool") {
    const matchKey = incoming.call_id || incoming.id;
    const idx = next.findIndex(
      (s) => s.kind === "tool" && (s.callId === matchKey || s.id === incoming.id)
    );
    const isFinished = incoming.status !== "running";
    if (idx >= 0) {
      const existing = next[idx];
      const computedLatency =
        incoming.latency_ms ??
        (isFinished && existing.startedAt ? Math.max(1, now - existing.startedAt) : existing.latencyMs);
      next[idx] = {
        ...existing,
        status: incoming.status,
        title: incoming.title || existing.title,
        detail: incoming.detail ?? existing.detail,
        tool: incoming.tool || existing.tool,
        agent: agent || existing.agent,
        latencyMs: computedLatency,
        completedAt: isFinished ? now : existing.completedAt,
      };
      return next;
    }
    next.push({
      id: incoming.id,
      kind: "tool",
      phase: incoming.phase || "tool",
      status: incoming.status || "running",
      title: incoming.title,
      detail: incoming.detail,
      tool: incoming.tool,
      agent: agent || undefined,
      callId: incoming.call_id,
      latencyMs: incoming.latency_ms,
      startedAt: now,
      completedAt: isFinished ? now : undefined,
    });
    return next;
  }

  if (incoming.kind === "todo") {
    const todos = Array.isArray(incoming.todos) ? incoming.todos : [];
    const allDone = todos.length > 0 && todos.every((t) => t.status === "completed");
    const status = allDone ? "completed" : "running";
    const idx = next.findIndex((s) => s.kind === "todo" && (s.agent || "") === agent);
    const step: ChatThinkingStep = {
      id: incoming.id || `todo:${agent}`,
      kind: "todo",
      phase: "planning",
      status,
      title: incoming.title || "Kế hoạch thực hiện",
      agent: agent || undefined,
      todos,
      startedAt: idx >= 0 ? next[idx].startedAt : now,
      completedAt: allDone ? now : undefined,
    };
    if (idx >= 0) {
      next[idx] = step;
    } else {
      next.push(step);
    }
    return next;
  }

  // Các bước thinking / ask_user / error: khép bước thinking đang chạy trước đó cùng làn agent.
  for (let i = next.length - 1; i >= 0; i -= 1) {
    const s = next[i];
    if (s.kind === "thinking" && s.status === "running" && (s.agent || "") === agent) {
      next[i] = {
        ...s,
        status: "completed",
        completedAt: now,
        latencyMs: s.latencyMs ?? (s.startedAt ? Math.max(1, now - s.startedAt) : undefined),
      };
      break;
    }
  }

  const existingIdx = next.findIndex((s) => s.id === incoming.id);
  const entry: ChatThinkingStep = {
    id: incoming.id,
    kind: incoming.kind || "thinking",
    phase: incoming.phase,
    status: incoming.status || "running",
    title: incoming.title,
    detail: incoming.detail,
    tool: incoming.tool,
    agent: agent || undefined,
    latencyMs: incoming.latency_ms,
    startedAt: now,
    completedAt: incoming.status && incoming.status !== "running" ? now : undefined,
  };
  if (existingIdx >= 0) {
    // Giữ mốc bắt đầu gốc: cập nhật sau không được reset thời gian đã chạy của bước.
    next[existingIdx] = { ...next[existingIdx], ...entry, startedAt: next[existingIdx].startedAt ?? now };
  } else {
    next.push(entry);
  }
  return next;
}

/** Kết thúc mọi bước còn đang `running` khi luồng SSE hoàn tất, dừng hoặc lỗi. */
export function finalizeThinkingSteps(
  steps: ChatThinkingStep[] | undefined,
  finalStatus: "completed" | "stopped" | "failed",
  now = Date.now()
): ChatThinkingStep[] {
  if (!steps || steps.length === 0) return [];
  return steps.map((step) => {
    if (step.status !== "running") return step;
    return {
      ...step,
      status: finalStatus,
      completedAt: now,
      latencyMs: step.latencyMs ?? (step.startedAt ? Math.max(1, now - step.startedAt) : undefined),
    };
  });
}
