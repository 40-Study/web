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
  return AGENT_LABELS[agent] ?? agent;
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
