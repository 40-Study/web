/**
 * Đổi câu hỏi nháp của AI (`POST /api/ai/quiz/generate`, type theo proto: multiple_choice | true_false | fill_blank)
 * sang body `POST /quizzes/:id/questions` hiện có. AI có thể trả đáp án đúng dạng chữ ("Hà Nội") hoặc dạng nhãn
 * ("B", "b)"), nên so khớp cả hai; không xác định được đáp án đúng thì câu bị đánh dấu không thêm được thay vì
 * lưu một câu sai đáp án vào quiz.
 */
import type { CreateQuestionDTO, QuestionType } from "@/services/quiz.service";
import type { AiQuizQuestion } from "@/services/ai.service";

export type MappedQuestion =
  | { ok: true; dto: Omit<CreateQuestionDTO, "display_order"> }
  | { ok: false; reason: string };

export const AI_QUESTION_TYPE_LABELS: Record<string, string> = {
  multiple_choice: "Trắc nghiệm",
  true_false: "Đúng / Sai",
  fill_blank: "Điền khuyết",
};

const norm = (s: string) => s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

/** "B", "b.", "(b)", "B)" → 1; không phải nhãn → -1. */
function labelIndex(answer: string, count: number): number {
  const m = /^\(?([a-z])[).:]?$/i.exec(answer.trim());
  if (!m) return -1;
  const i = m[1].toLowerCase().charCodeAt(0) - 97;
  return i < count ? i : -1;
}

/** Bỏ tiền tố nhãn "A. ", "B) " mà AI hay gắn vào lựa chọn, để so chữ với correct_answer. */
const stripLabel = (choice: string) => choice.replace(/^\(?[a-z][).:]\s+/i, "");

function correctIndexes(choices: string[], correct: string): number[] {
  const target = norm(correct);
  const byText = choices
    .map((c, i) => (norm(c) === target || norm(stripLabel(c)) === norm(stripLabel(correct)) ? i : -1))
    .filter((i) => i >= 0);
  if (byText.length > 0) return byText;
  const byLabel = labelIndex(correct, choices.length);
  return byLabel >= 0 ? [byLabel] : [];
}

const TRUE_WORDS = new Set(["đúng", "dung", "true", "t", "yes", "có", "co"]);
const FALSE_WORDS = new Set(["sai", "false", "f", "no", "không", "khong"]);

function answers(texts: string[], correct: number[]) {
  return texts.map((text, i) => ({ answer_text: text, is_correct: correct.includes(i), display_order: i + 1 }));
}

export function mapAiQuestion(q: AiQuizQuestion): MappedQuestion {
  const text = (q.question ?? "").trim();
  if (!text) return { ok: false, reason: "Câu hỏi trống." };
  const explanation = q.explanation?.trim() || undefined;
  const base = (question_type: QuestionType, list: CreateQuestionDTO["answers"]): MappedQuestion => ({
    ok: true,
    dto: { question_text: text, question_type, explanation, points: 1, answers: list },
  });
  const correct = (q.correct_answer ?? "").trim();

  if (q.type === "fill_blank") {
    if (!correct) return { ok: false, reason: "AI không đưa đáp án cho câu điền khuyết." };
    // Điền khuyết: mỗi đáp án là một cách viết được chấp nhận, đều is_correct (như form cuộc thi).
    return base("fill_blank", [{ answer_text: correct, is_correct: true, display_order: 1 }]);
  }

  if (q.type === "true_false") {
    const word = norm(correct);
    const isTrue = TRUE_WORDS.has(word);
    if (!isTrue && !FALSE_WORDS.has(word)) return { ok: false, reason: "Không xác định được đáp án Đúng/Sai." };
    return base("true_false", answers(["Đúng", "Sai"], [isTrue ? 0 : 1]));
  }

  if (q.type === "multiple_choice") {
    const choices = (q.choices ?? []).map((c) => c.trim()).filter(Boolean);
    if (choices.length < 2) return { ok: false, reason: "Câu trắc nghiệm cần ít nhất 2 lựa chọn." };
    const right = correctIndexes(choices, correct);
    if (right.length === 0) return { ok: false, reason: "Không xác định được đáp án đúng." };
    // Một đáp án đúng → single_choice (học viên chọn 1); nhiều đáp án khớp → multiple_choice.
    return base(right.length === 1 ? "single_choice" : "multiple_choice", answers(choices, right));
  }

  return { ok: false, reason: `Loại câu hỏi "${q.type}" chưa hỗ trợ.` };
}
