import { api, refreshSession } from "@/lib/api-client";
import { ApiError, AuthError, NetworkError, RateLimitError } from "@/lib/errors";
import { AiUnavailableError, type AiChatAction } from "@/services/ai.service";
import type { ChatThinkingEvent } from "@/components/ai/chat-thinking";
import { SseParser } from "@/components/ai/sse-parser";
import type {
  SessionAnalytics,
  StudyQuizAnswer,
  StudyQuizSet,
  StudyQuizSubmitResponse,
} from "@/types/study-session-analytics";

export type {
  AttentionBin,
  QuizIntervention,
  SessionAnalytics,
  SessionAnalyticsKpis,
  StudyChapter,
  StudyFocusState,
  StudyQuizAnswer,
  StudyQuizQuestion,
  StudyQuizResult,
  StudyQuizSet,
  StudyQuizSubmitResponse,
} from "@/types/study-session-analytics";

/** Backend bọc body trong `{data: …}`; chấp nhận cả body trần để không phụ thuộc vào lớp bọc. */
function unwrapBody<T>(body: unknown): T {
  const wrapped = body as { data?: unknown } | null;
  return (wrapped && typeof wrapped === "object" && "data" in wrapped ? wrapped.data : body) as T;
}

export type StudyScope =
  | { lesson_id: string; session_id?: never }
  | { session_id: string; lesson_id?: never };
export interface StudySegment {
  start: number;
  end: number;
  text: string;
}
export interface StudyContextInfo {
  segment_count: number;
  has_materials: boolean;
  last_end: number;
  updated_at?: string;
}
export interface StudyQuestion {
  id: string;
  question: string;
  options: string[];
  difficulty: "easy" | "medium" | "hard";
  source_start: number;
  source_end: number;
  correct_answer?: number;
  explanation?: string;
}
export interface StudyTicket {
  id: string;
  question: StudyQuestion;
  issued_at: string;
  deadline: string;
  answered: boolean;
  choice: number | null;
  correct: boolean;
  timed_out: boolean;
}
export interface StudyPoolInfo {
  summary: string[];
  is_teachable: boolean;
  count: number;
  created_at: string;
}
export interface StudyReport {
  user_name?: string;
  is_demo?: boolean;
  user_id: string;
  answered: number;
  correct: number;
  timed_out: number;
  response_score: number | null;
  comprehension_score: number | null;
  results: StudyTicket[];
  observed_seconds: number;
  on_tab_percentage: number | null;
  timeline: Record<
    string,
    { seconds: number; on_tab_seconds: number; pauses: number; rewinds: number }
  > | null;
}
export const studyAssistService = {
  status: (scope: StudyScope) =>
    api
      .post<{
        data: {
          pool: StudyPoolInfo | null;
          ticket: StudyTicket | null;
          server_time: string;
          lesson_id?: string;
          context?: StudyContextInfo;
        };
      }>("/study-assist/status", scope)
      .then((r) => r.data.data),
  syncContext: (
    scope: StudyScope,
    segments: StudySegment[],
    materials = "",
    append = true
  ) =>
    api
      .post<{ data: StudyContextInfo }>("/study-assist/context", {
        ...scope,
        segments,
        materials,
        append,
      })
      .then((r) => r.data.data),
  observe: (
    scope: StudyScope,
    data: {
      id: string;
      position: number;
      seconds: number;
      on_tab_seconds: number;
      pauses: number;
      rewinds: number;
    }
  ) => api.post("/study-assist/observe", { ...scope, ...data }).then(() => undefined),
  document: (scope: StudyScope, file: File) => {
    const body = new FormData();
    Object.entries(scope).forEach(([k, v]) => {
      if (v) body.append(k, v);
    });
    body.append("file", file);
    return api
      .post<{
        data: { name: string; text: string };
      }>("/study-assist/document", body, { headers: { "Content-Type": undefined }, timeout: 60000 })
      .then((r) => r.data.data);
  },
  transcribe: (scope: StudyScope, audio: Blob, signal?: AbortSignal) => {
    const body = new FormData();
    Object.entries(scope).forEach(([k, v]) => {
      if (v) body.append(k, v);
    });
    body.append("audio", audio, "lesson.media");
    return api
      .post<{
        data: { segments: StudySegment[] };
      }>("/study-assist/transcribe", body, {
        timeout: 320000,
        signal,
        headers: { "Content-Type": undefined },
      })
      .then((r) => r.data.data.segments);
  },
  generate: (
    scope: StudyScope,
    segments: StudySegment[],
    materials: string,
    count: number,
    signal?: AbortSignal
  ) =>
    api
      .post<{
        data: StudyPoolInfo;
      }>(
        "/study-assist/generate",
        { ...scope, segments, materials, count },
        { timeout: 100000, signal }
      )
      .then((r) => r.data.data),
  next: (scope: StudyScope) =>
    api
      .post<{ data: StudyTicket | null; server_time: string }>("/study-assist/next", scope)
      .then((r) => ({ ticket: r.data.data, serverTime: r.data.server_time })),
  answer: (scope: StudyScope, ticketId: string, choice: number | null) =>
    api
      .post<{
        data: StudyTicket;
      }>("/study-assist/answer", { ...scope, ticket_id: ticketId, choice })
      .then((r) => r.data.data),
  /** `truncated` true khi lớp vượt giới hạn backend (1000 học viên); `reports` chỉ có phần đầu. */
  report: (scope: StudyScope) =>
    api
      .post<{ data: StudyReport[]; truncated?: boolean }>("/study-assist/report", scope)
      .then((r) => ({ reports: r.data.data, truncated: r.data.truncated === true })),
  /**
   * Xin quiz can thiệp 2 phút khi học viên mất tập trung.
   * Trả `null` khi không có quiz để hiện: 204 (đang cooldown 5 phút, thi, hoặc đoạn học không đủ kiến thức)
   * hoặc 409 (đã có gói quiz đang mở).
   */
  triggerIntervention: async (
    scope: StudyScope,
    triggerSec: number,
    reason: string,
    signal?: AbortSignal
  ): Promise<StudyQuizSet | null> => {
    try {
      const res = await api.post("/study-assist/intervention/trigger", {
        ...scope,
        trigger_sec: triggerSec,
        reason,
      }, { timeout: 100_000, signal }); // = timeout proxy: AI sinh quiz mất 60–90 s
      if (res.status === 204) return null;
      return unwrapBody<{ quiz_set?: StudyQuizSet } | null>(res.data)?.quiz_set ?? null;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) return null;
      throw error;
    }
  },
  /** Nộp cả gói; nộp muộn sau deadline vẫn được nhận (câu thiếu tính sai). */
  submitIntervention: (quizSetId: string, answers: StudyQuizAnswer[]) =>
    api
      .post("/study-assist/intervention/submit", { quiz_set_id: quizSetId, answers })
      .then((r) => unwrapBody<StudyQuizSubmitResponse>(r.data)),
  /** `userId` chỉ dùng khi giáo viên hoặc phụ huynh xem học viên cụ thể. */
  getSessionAnalytics: (scope: StudyScope, userId?: string, signal?: AbortSignal) =>
    api
      .get("/study-assist/session-analytics", {
        params: { ...scope, ...(userId ? { user_id: userId } : {}) },
        signal,
      })
      .then((r) => unwrapBody<SessionAnalytics>(r.data)),
};

export interface StudyAskStreamResult {
  outcome: "completed" | "aborted";
  sessionId?: string;
  /** Thẻ hành động đã chuẩn hoá từ sự kiện cuối (chỉ giáo viên của buổi live mới nhận). */
  actions?: AiChatAction[];
}

/** Stream hỏi đáp AI bám sát nội dung bài giảng live/video qua SSE (`POST /api/study-assist/ask/stream`). */
export async function streamStudyAsk(
  input: StudyScope & { question: string; chat_session_id?: string },
  onChunk: (text: string) => void,
  signal: AbortSignal,
  onThinking?: (event: ChatThinkingEvent) => void
): Promise<StudyAskStreamResult> {
  const post = () =>
    fetch("/api/study-assist/ask/stream", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(input),
      signal,
    });

  const send = async (): Promise<Response | null> => {
    try {
      return await post();
    } catch {
      if (signal.aborted) return null;
      throw new NetworkError();
    }
  };

  let res = await send();
  if (res?.status === 401) {
    try {
      await refreshSession();
    } catch {
      throw new AuthError("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
    }
    res = await send();
  }
  if (!res) return { outcome: "aborted" };
  if (!res.ok) {
    let body: { code?: string; message?: string } = {};
    try {
      body = (await res.json()) as { code?: string; message?: string };
    } catch {
      body = {};
    }
    if (res.status === 503) throw new AiUnavailableError();
    if (res.status === 401) throw new AuthError("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after"));
      throw new RateLimitError(Number.isFinite(retry) && retry > 0 ? retry : undefined);
    }
    throw new ApiError(
      res.status,
      body.code ?? "UNKNOWN",
      res.status >= 400 && res.status < 500 && body.message
        ? body.message
        : "Không thể gửi câu hỏi lúc này, vui lòng thử lại."
    );
  }
  if (!res.body) throw new NetworkError();

  let sessionId = res.headers.get("x-ai-session-id")?.trim() || undefined;
  let actions: AiChatAction[] | undefined;
  const reader = res.body.getReader();
  const parser = new SseParser();
  const handle = (events: ReturnType<SseParser["push"]>): boolean => {
    for (const event of events) {
      if (event.kind === "error") throw new AiUnavailableError();
      if (event.sessionId) sessionId = event.sessionId;
      if (event.kind === "thinking") {
        onThinking?.(event.thinking);
        continue;
      }
      if (event.chunk) onChunk(event.chunk);
      if (event.actions?.length) actions = event.actions;
      if (event.isFinal) return true;
    }
    return false;
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        handle(parser.end());
        return { outcome: "completed", sessionId, ...(actions ? { actions } : {}) };
      }
      if (handle(parser.push(value))) {
        await reader.cancel().catch(() => undefined);
        return { outcome: "completed", sessionId, ...(actions ? { actions } : {}) };
      }
    }
  } catch (error) {
    if (signal.aborted) return { outcome: "aborted", sessionId };
    if (error instanceof AiUnavailableError) throw error;
    throw new NetworkError();
  }
}
