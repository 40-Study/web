import type { ThinkingEvent } from "@/services/open-design.service";
import type { ThinkingStep } from "./project";

/** Sự kiện chỉ để báo trạng thái chung, không thành một dòng trên timeline. */
const HIDDEN_TYPES = new Set(["done", "message"]);
const MAX_TEXT = 4000;

/**
 * Gộp một sự kiện `ai_studio.thinking` vào timeline (upsert theo event_id, nối delta của dòng suy nghĩ),
 * giống cách UI AIZ dựng ThinkingProcess từ conversation.thinking.
 */
export function applyThinkingEvent(steps: ThinkingStep[], ev: ThinkingEvent): ThinkingStep[] {
  if (HIDDEN_TYPES.has(ev.event_type)) return steps;
  const index = steps.findIndex((s) => s.event_id === ev.event_id);
  const prev = index >= 0 ? steps[index] : undefined;
  const next: ThinkingStep = {
    event_id: ev.event_id,
    phase: ev.phase,
    event_type: ev.event_type,
    status: ev.status,
    title: ev.title || prev?.title,
    detail: ev.detail ?? prev?.detail,
    tool: ev.tool || prev?.tool,
    output: ev.output ?? prev?.output,
    latency_ms: ev.latency_ms ?? prev?.latency_ms,
    text: ev.delta ? ((prev?.text ?? "") + ev.delta).slice(-24000) : prev?.text,
  };
  if (index < 0) return [...steps, next];
  const copy = steps.slice();
  copy[index] = next;
  return copy;
}

/** Timeline lưu cùng tin nhắn: ưu tiên bản live từ socket (có chữ suy nghĩ), không có thì dựng từ HTTP. */
export function finalizeThinking(
  live: ThinkingStep[],
  httpSteps: ThinkingEvent[],
  thinking: string
): ThinkingStep[] {
  let steps = live.some((s) => s.event_type === "artifact")
    ? live
    : httpSteps.reduce<ThinkingStep[]>((acc, ev) => applyThinkingEvent(acc, ev), []);
  if (thinking && !steps.some((s) => s.event_type === "reasoning" && s.text)) {
    const firstReasoning = steps.findIndex((s) => s.event_type === "reasoning");
    const row: ThinkingStep = {
      event_id: "reasoning",
      phase: "planning",
      event_type: "reasoning",
      status: "completed",
      title: "Đã suy nghĩ",
      text: thinking,
    };
    steps =
      firstReasoning >= 0
        ? steps.map((s, i) => (i === firstReasoning ? { ...s, text: thinking } : s))
        : [row, ...steps];
  }
  // Dòng còn "running" khi đã xong (ví dụ mất sự kiện kết thúc) coi như hoàn tất.
  return steps.slice(0, 60).map((s) => ({
    ...s,
    status: s.status === "running" ? "completed" : s.status,
    title: s.title?.slice(0, 300),
    detail: s.detail?.slice(0, 800),
    output: s.output?.slice(0, 800),
    text: s.text ? s.text.slice(-MAX_TEXT) : undefined,
  }));
}

export function formatDuration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} giây`;
  return `${Math.floor(seconds / 60)} phút ${seconds % 60} giây`;
}
