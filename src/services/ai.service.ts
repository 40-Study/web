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

export interface AiChatRequest {
  session_id?: string;
  message: string;
  context?: string;
}

export interface AiChatResponse {
  session_id: string;
  response: string;
  tokens_used: number;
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
