/**
 * Bài nộp trắc nghiệm: học viên gửi `{"answers":[chỉ số đáp án đã chọn, ...]}` (language `json`), backend chấm rồi ghi đè `code` bằng
 * `{"answers":[...],"correct":n,"total":n,"score":0-100}`. Người chấm cần xem từng câu (đề, đáp án đã chọn, đúng / sai) chứ không phải
 * JSON thô; đề và đáp án đúng lấy từ `starter_code` của bài (chỉ người quản lý bài đọc được).
 */
import { multipleChoiceQuestionsOf } from "@/app/(live)/rooms/[roomName]/tabs/exercise-panel-edit-helpers";

export interface QuizReviewRow {
  number: number;
  /** Nội dung câu hỏi; rỗng khi không đọc được đề. */
  question: string;
  /** Đáp án học viên chọn; null khi bỏ trống / không đọc được chỉ số. */
  chosen: { letter: string; text: string } | null;
  /** Đáp án đúng; null khi không đọc được đề. */
  correct: { letter: string; text: string } | null;
  isCorrect: boolean;
}

const LETTERS = ["A", "B", "C", "D"];

/** Chỉ số đáp án học viên chọn theo từng câu; null khi `code` không phải JSON trắc nghiệm. */
export function parseQuizAnswers(code: string | undefined | null): number[] | null {
  try {
    const parsed: unknown = JSON.parse(code ?? "");
    const answers = (parsed as { answers?: unknown } | null)?.answers;
    if (!Array.isArray(answers)) return null;
    return answers.map((a) => (typeof a === "number" && Number.isInteger(a) ? a : -1));
  } catch {
    return null;
  }
}

export function isQuizLanguage(language: string | undefined | null): boolean {
  return (language ?? "").trim().toLowerCase() === "json";
}

function option(answers: string[] | undefined, index: number): { letter: string; text: string } | null {
  if (index < 0 || index >= LETTERS.length) return null;
  return { letter: LETTERS[index], text: answers?.[index] ?? "" };
}

/**
 * Ghép đáp án đã chọn với đề: `starterCode` là `starter_code` của bài. Không có đề (lỗi tải / người xem không có quyền) thì mỗi
 * câu chỉ có đáp án đã chọn, không biết đúng sai.
 */
export function buildQuizReview(starterCode: string | undefined | null, answers: number[]): QuizReviewRow[] {
  const hasKey = !!starterCode?.trim();
  const questions = hasKey ? multipleChoiceQuestionsOf(starterCode) : [];
  const count = Math.max(questions.length, answers.length);
  return Array.from({ length: count }, (_, i) => {
    const q = questions[i];
    const picked = answers[i] ?? -1;
    return {
      number: i + 1,
      question: q?.question ?? "",
      chosen: option(q?.answers, picked),
      correct: q ? option(q.answers, q.correctIndex) : null,
      isCorrect: !!q && picked === q.correctIndex,
    };
  });
}
