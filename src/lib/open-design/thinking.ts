import { z } from "zod";
import { thinkingStepSchema, type ThinkingStep } from "./project";

/** Sự kiện chỉ để báo trạng thái chung, không thành một dòng trên timeline. */
const HIDDEN_TYPES = new Set(["done", "message"]);
const MAX_TEXT = 4000;

/**
 * Sự kiện `ai_studio.thinking` (socket) hoặc một phần tử `steps` của kết quả HTTP, đã kiểm kiểu. Chỉ `event_id` bắt buộc:
 * khung delta có thể chỉ mang `event_id` + `delta` của một dòng đã có. Trường sai kiểu (vd. `status` lạ, `delta` không
 * phải chuỗi) làm cả sự kiện bị bỏ. Dữ liệu này đi vào tin nhắn rồi vào `saveProjects` (zod strict): một phần tử sai từng
 * làm mọi lần lưu dự án sau đó ném lỗi và thay đổi chỉ còn trong bộ nhớ.
 */
const thinkingEventSchema = z.object({
  run_id: z.string().optional(),
  event_id: z.string().min(1),
  phase: z.string().optional(),
  event_type: z.string().optional(),
  status: z.enum(["running", "completed", "failed"]).optional(),
  title: z.string().optional(),
  detail: z.string().optional(),
  tool: z.string().optional(),
  output: z.string().optional(),
  delta: z.string().optional(),
  latency_ms: z.number().finite().optional(),
});
export type ThinkingEventInput = z.infer<typeof thinkingEventSchema>;

/** Sự kiện hợp lệ, hoặc `null` để nơi gọi bỏ qua. */
export function parseThinkingEvent(raw: unknown): ThinkingEventInput | null {
  const parsed = thinkingEventSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Gộp một sự kiện `ai_studio.thinking` vào timeline (upsert theo event_id, nối delta của dòng suy nghĩ),
 * giống cách UI AIZ dựng ThinkingProcess từ conversation.thinking.
 */
export function applyThinkingEvent(steps: ThinkingStep[], raw: unknown): ThinkingStep[] {
  const ev = parseThinkingEvent(raw);
  if (!ev || (ev.event_type && HIDDEN_TYPES.has(ev.event_type))) return steps;
  const index = steps.findIndex((s) => s.event_id === ev.event_id);
  const prev = index >= 0 ? steps[index] : undefined;
  // Trường vắng lấy lại từ dòng đã có; độ dài cắt theo giới hạn của thinkingStepSchema để không bị loại oan.
  const candidate = {
    event_id: ev.event_id,
    phase: ev.phase ?? prev?.phase,
    event_type: ev.event_type ?? prev?.event_type,
    status: ev.status ?? prev?.status,
    title: (ev.title || prev?.title)?.slice(0, 300),
    detail: (ev.detail ?? prev?.detail)?.slice(0, 800),
    tool: (ev.tool || prev?.tool)?.slice(0, 60),
    output: (ev.output ?? prev?.output)?.slice(0, 800),
    latency_ms: ev.latency_ms ?? prev?.latency_ms,
    text: ev.delta ? ((prev?.text ?? "") + ev.delta).slice(-24000) : prev?.text,
  };
  // Dòng mới thiếu phase/event_type/status (vd. khung delta của dòng chưa từng thấy) không thành bước hợp lệ: bỏ.
  const checked = thinkingStepSchema.safeParse(candidate);
  if (!checked.success) return steps;
  const next = checked.data;
  if (index < 0) return [...steps, next];
  const copy = steps.slice();
  copy[index] = next;
  return copy;
}

/** Timeline lưu cùng tin nhắn: ưu tiên bản live từ socket (có chữ suy nghĩ), không có thì dựng từ HTTP. */
export function finalizeThinking(
  live: ThinkingStep[],
  httpSteps: unknown,
  thinking: string
): ThinkingStep[] {
  // `steps` của HTTP chưa được kiểm: không phải mảng thì coi như rỗng, từng phần tử đi qua applyThinkingEvent (có kiểm).
  const rawSteps: unknown[] = Array.isArray(httpSteps) ? httpSteps : [];
  let steps = live.some((s) => s.event_type === "artifact")
    ? live
    : rawSteps.reduce<ThinkingStep[]>((acc, ev) => applyThinkingEvent(acc, ev), []);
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
  // Dòng còn "running" khi đã xong (ví dụ mất sự kiện kết thúc) coi như hoàn tất. Lọc lần cuối bằng chính schema lưu
  // trữ: timeline đi vào tin nhắn và saveProjects, một dòng sai không được chặn việc lưu cả dự án.
  return steps
    .slice(0, 60)
    .map((s) => ({
      ...s,
      status: s.status === "running" ? ("completed" as const) : s.status,
      title: s.title?.slice(0, 300),
      detail: s.detail?.slice(0, 800),
      output: s.output?.slice(0, 800),
      text: s.text ? s.text.slice(-MAX_TEXT) : undefined,
    }))
    .flatMap((s) => {
      const checked = thinkingStepSchema.safeParse(s);
      return checked.success ? [checked.data] : [];
    });
}

export function formatDuration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} giây`;
  return `${Math.floor(seconds / 60)} phút ${seconds % 60} giây`;
}
