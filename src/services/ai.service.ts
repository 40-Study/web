/**
 * Trợ lý AI — `/api/ai/*` (contract C2, backend PR #166). JSON snake_case, envelope `{ message, data }`.
 *
 * AI tắt / không kết nối được → 503 `{ message, code: "ai_unavailable", error: "ai_unavailable" }`. Interceptor
 * chung (lib/api-client) bỏ body của mọi lỗi 5xx, nên code-hint tự nhận 503 (validateStatus) để đọc `error_category`
 * backend vẫn kèm khi AI tắt.
 */
import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";

type R<T> = { message: string; data: T };

export const AI_UNAVAILABLE_CODE = "ai_unavailable";

/** Câu hiển thị thống nhất khi AI không khả dụng (contract C2: không ẩn mục, có nút thử lại). */
export const AI_UNAVAILABLE_MESSAGE = "Trợ lý AI tạm không khả dụng";

export class AiUnavailableError extends Error {
  constructor() {
    super(AI_UNAVAILABLE_MESSAGE);
    this.name = "AiUnavailableError";
  }
}

/** Lỗi "AI không khả dụng": lỗi riêng, hoặc ApiError 503 (interceptor đổi 5xx thành câu chung, không còn code). */
export function isAiUnavailable(error: unknown): boolean {
  if (error instanceof AiUnavailableError) return true;
  return error instanceof ApiError && error.status === 503;
}

// Qwen chạy CPU: backend chờ tới 60 s (chat/hint) và 120 s (quiz). Timeout axios mặc định 15 s cắt sớm.
const CHAT_TIMEOUT_MS = 70_000;
const QUIZ_TIMEOUT_MS = 130_000;

export interface AiHealth {
  healthy: boolean;
  models_status: Record<string, string>;
}

/** Loại màn hình đang mở, suy ra từ route (xem components/ai/global/ai-page-context.ts). */
export type AiChatPageKind =
  | "home"
  | "course"
  | "lesson"
  | "video"
  | "live_session"
  | "schedule"
  | "parent"
  | "parent_child"
  | "teacher"
  | "teacher_class"
  | "studio"
  | "other";

/** Trang người dùng đang xem khi hỏi. Backend chỉ coi là gợi ý ngữ cảnh và tự kiểm quyền với `id`. */
export interface AiChatPage {
  kind: AiChatPageKind;
  id?: string;
  path: string;
}

export type AiChatAttachmentKind = "course" | "lesson" | "video" | "session" | "child" | "class";

/** Đối tượng người dùng đính kèm vào câu hỏi; backend kiểm quyền từng mục, mục không hợp lệ bị bỏ. */
export interface AiChatAttachment {
  kind: AiChatAttachmentKind;
  id: string;
}

/** Backend nhận tối đa 5 đính kèm mỗi lượt hỏi. */
export const AI_CHAT_MAX_ATTACHMENTS = 5;

export type AiChatActionKind =
  | "message_teacher"
  | "message_child"
  | "open_course"
  | "open_lesson"
  // Chỉ giảng viên: nhắn học sinh của lớp mình, duyệt/từ chối đơn xin nghỉ đang chờ, mở trang lớp / chấm bài / đơn xin nghỉ.
  | "message_student"
  | "approve_absence_request"
  | "reject_absence_request"
  | "open_class"
  | "open_grading"
  | "open_absence_requests"
  // Giảng viên: nhắn phụ huynh của học sinh trong lớp mình; tạo / đổi giờ / huỷ buổi học; gia hạn bài tập; xin nghỉ.
  | "message_parent"
  | "create_class_session"
  | "reschedule_class_session"
  | "cancel_class_session"
  | "extend_assignment_deadline"
  | "create_leave_request"
  // Giảng viên: mở phòng dạy ngay (tạo buổi bắt đầu từ bây giờ rồi vào phòng).
  | "start_class_now"
  // Mọi vai: việc riêng trên lịch cá nhân. Phụ huynh: ghi chú vào đánh giá buổi học của con, mở trang học phí.
  | "create_personal_event"
  | "add_evaluation_note"
  | "open_tuition"
  // Giảng viên trong phòng live: giao bài AI vừa soạn nháp (`target_id` = mã bản nháp). Chỉ giao khi bấm "Giao ngay".
  | "create_live_assignment";

/** Kết quả chạy thử lời giải mẫu của bản nháp bài tập live trên máy chấm. */
export type LiveAssignmentVerification = "passed" | "skipped" | "judge_unavailable";

/**
 * `payload` của thẻ `create_live_assignment` (backend điền từ bản nháp, chỉ để hiển thị). Mọi trường đều tuỳ chọn vì
 * `parsePayload` bỏ chuỗi rỗng và dữ liệu do mô hình đề xuất nên không tin tuyệt đối.
 */
export interface LiveAssignmentPayload {
  kind?: "code" | "multiple_choice" | "essay";
  title?: string;
  session_id?: string;
  duration_minutes?: number;
  tests_total?: number;
  tests_hidden?: number;
  questions?: number;
  /** Chuỗi ngôn ngữ cách nhau dấu phẩy, vd. "python, cpp". */
  languages?: string;
  verification?: LiveAssignmentVerification;
}

/** Trường `payload` của thẻ: chỉ giữ chuỗi, số, boolean và mảng chuỗi (dữ liệu do mô hình đề xuất, backend đã kiểm). */
export type AiActionPayload = Record<string, string | number | boolean | string[]>;

/**
 * Thẻ hành động AI đề xuất (backend đã kiểm đích hợp lệ). AI không tự ghi gì: `message_*` chỉ gửi sau khi người dùng
 * bấm xác nhận, `open_*` chỉ điều hướng tới `href`.
 */
export interface AiChatAction {
  kind: AiChatActionKind;
  target_id: string;
  label: string;
  href?: string;
  text?: string;
  /** Thẻ `message_*`: tài khoản nhận tin (backend điền sau khi kiểm đích). Vắng thì dùng `target_id`. */
  recipient_user_id?: string;
  /** Tham số của các thẻ ghi dữ liệu (giờ học, lớp, hạn nộp...). Tên trường theo từng `kind`, xem ai-action-executors. */
  payload?: AiActionPayload;
}

export interface AiChatRequest {
  session_id?: string;
  message: string;
  context?: string;
  page?: AiChatPage;
  attachments?: AiChatAttachment[];
}

export interface AiChatResponse {
  session_id: string;
  response: string;
  tokens_used: number;
  /** Chưa chuẩn hoá: luôn đưa qua `parseAiChatActions` trước khi dùng. */
  actions?: unknown;
}

const ACTION_KINDS: readonly AiChatActionKind[] = [
  "message_teacher",
  "message_child",
  "open_course",
  "open_lesson",
  "message_student",
  "approve_absence_request",
  "reject_absence_request",
  "open_class",
  "open_grading",
  "open_absence_requests",
  "message_parent",
  "create_class_session",
  "reschedule_class_session",
  "cancel_class_session",
  "extend_assignment_deadline",
  "create_leave_request",
  "start_class_now",
  "create_personal_event",
  "add_evaluation_note",
  "open_tuition",
  "create_live_assignment",
];

/** Thẻ không có đối tượng đích (việc riêng của chính người dùng): backend gửi `target_id` rỗng. */
const NO_TARGET_KINDS: readonly AiChatActionKind[] = ["create_personal_event"];

/** Thẻ chỉ điều hướng: luôn cần đường dẫn nội bộ hợp lệ. */
export const isOpenActionKind = (kind: AiChatActionKind) => kind.startsWith("open_");

/**
 * Chỉ nhận đường dẫn nội bộ cùng origin. Từ chối mọi khoảng trắng/ký tự điều khiển (trình duyệt lặng lẽ bỏ tab,
 * xuống dòng khi phân giải URL nên "/\t/host" thành "//host"), rồi phân giải thật bằng `URL` và so origin.
 */
function parsePayload(raw: unknown): AiActionPayload | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: AiActionPayload = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string") {
      if (value.trim()) out[key] = value.trim();
    } else if (typeof value === "number" || typeof value === "boolean") out[key] = value;
    else if (Array.isArray(value) && value.every((v) => typeof v === "string")) out[key] = value as string[];
  }
  return Object.keys(out).length ? out : undefined;
}

function safeInternalHref(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/")) return undefined;
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f-\u009f\\]/.test(value)) return undefined;
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost";
  try {
    return new URL(value, origin).origin === origin ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Chuẩn hoá `actions` từ sự kiện SSE cuối hoặc JSON `/ai/chat`: bỏ mục sai kiểu, loại lạ, thiếu đích, hoặc thẻ
 * `open_*` không có đường dẫn nội bộ hợp lệ. Dữ liệu này do mô hình đề xuất nên không tin bất kỳ trường nào.
 */
export function parseAiChatActions(raw: unknown): AiChatAction[] {
  if (!Array.isArray(raw)) return [];
  const out: AiChatAction[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const kind = a.kind as AiChatActionKind;
    if (!ACTION_KINDS.includes(kind)) continue;
    if (typeof a.target_id !== "string") continue;
    if (!a.target_id.trim() && !NO_TARGET_KINDS.includes(kind)) continue;
    const href = safeInternalHref(a.href);
    if (isOpenActionKind(kind) && !href) continue;
    const payload = parsePayload(a.payload);
    out.push({
      kind,
      target_id: a.target_id.trim(),
      label: typeof a.label === "string" ? a.label.trim() : "",
      ...(href ? { href } : {}),
      ...(typeof a.text === "string" && a.text.trim() ? { text: a.text.trim() } : {}),
      ...(typeof a.recipient_user_id === "string" && a.recipient_user_id.trim()
        ? { recipient_user_id: a.recipient_user_id.trim() }
        : {}),
      ...(payload ? { payload } : {}),
    });
  }
  return out;
}

export type CodeErrorCategory = "syntax" | "runtime" | "mle" | "tle" | "wrong_answer";
export type HintLevel = 1 | 2 | 3;

export interface AiCodeHintRequest {
  assignment_id?: string;
  lesson_content_id?: string;
  language: string;
  source_code: string;
  last_submission_id?: string;
  hint_level: HintLevel;
}

/** `hint` null khi AI tắt; `error_category` vẫn có (rule-based ở backend). */
export interface AiCodeHintResult {
  available: boolean;
  hint: string | null;
  error_category: CodeErrorCategory | null;
  hint_level: HintLevel;
}

export type AiQuizDifficulty = "easy" | "medium" | "hard";
export type AiQuizLanguage = "vi" | "en";

export interface AiQuizGenerateRequest {
  content: string;
  num_questions: number;
  difficulty: AiQuizDifficulty;
  language: AiQuizLanguage;
}

/** `type` theo proto AI: "multiple_choice" | "true_false" | "fill_blank" (giữ string để không vỡ khi AI thêm loại). */
export interface AiQuizQuestion {
  type: string;
  question: string;
  choices: string[];
  correct_answer: string;
  explanation: string;
}

const ERROR_CATEGORIES: readonly CodeErrorCategory[] = ["syntax", "runtime", "mle", "tle", "wrong_answer"];

function toCategory(value: unknown): CodeErrorCategory | null {
  return ERROR_CATEGORIES.includes(value as CodeErrorCategory) ? (value as CodeErrorCategory) : null;
}

export const aiService = {
  /** GET /ai/health — luôn 200; AI tắt thì healthy:false. */
  health: (signal?: AbortSignal) =>
    api.get<R<AiHealth>>("/ai/health", { signal }).then((r) => r.data.data),

  /** POST /ai/chat — đường dự phòng khi không stream được. */
  chat: async (input: AiChatRequest, signal?: AbortSignal): Promise<AiChatResponse> => {
    try {
      const r = await api.post<R<AiChatResponse>>("/ai/chat", input, { signal, timeout: CHAT_TIMEOUT_MS });
      return r.data.data;
    } catch (error) {
      if (isAiUnavailable(error)) throw new AiUnavailableError();
      throw error;
    }
  },

  /** POST /ai/code-hint — 503 vẫn trả kết quả (available:false) để hiện loại lỗi tiếng Việt. */
  codeHint: async (input: AiCodeHintRequest): Promise<AiCodeHintResult> => {
    const r = await api.post<R<{ hint: string; error_category: unknown; hint_level: HintLevel }> & {
      error_category?: unknown;
      hint_level?: HintLevel;
    }>("/ai/code-hint", input, {
      timeout: CHAT_TIMEOUT_MS,
      validateStatus: (status: number) => (status >= 200 && status < 300) || status === 503,
    });
    if (r.status === 503) {
      return {
        available: false,
        hint: null,
        error_category: toCategory(r.data?.error_category),
        hint_level: r.data?.hint_level ?? input.hint_level,
      };
    }
    const data = r.data.data;
    return {
      available: true,
      hint: data.hint,
      error_category: toCategory(data.error_category),
      hint_level: data.hint_level ?? input.hint_level,
    };
  },

  /** POST /ai/quiz/generate — chỉ giảng viên/admin; câu hỏi nháp, backend không lưu. */
  generateQuiz: async (input: AiQuizGenerateRequest): Promise<AiQuizQuestion[]> => {
    try {
      const r = await api.post<R<{ questions: AiQuizQuestion[] | null }>>("/ai/quiz/generate", input, {
        timeout: QUIZ_TIMEOUT_MS,
      });
      return (r.data.data.questions ?? []).map((q) => ({ ...q, choices: q.choices ?? [] }));
    } catch (error) {
      if (isAiUnavailable(error)) throw new AiUnavailableError();
      throw error;
    }
  },
};
