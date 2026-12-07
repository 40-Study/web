/**
 * Giá trị + luật kiểm của bộ câu hỏi bài trắc nghiệm ở màn "Sửa đề". Câu hỏi và đáp án đúng nằm trong `starter_code` dạng JSON
 * `{type: "multiple_choice", questions: [{question, answers[4], correctIndex}]}` (cùng định dạng phòng live ghi và backend chấm), nên
 * lưu câu hỏi = PUT /assignments/:id với `starter_code` mới. Đọc lại câu hỏi dùng chung helper của phòng live.
 */
import {
  multipleChoiceQuestionsOf,
  type McQuestionDraft,
} from "@/app/(live)/rooms/[roomName]/tabs/exercise-panel-edit-helpers";

export type { McQuestionDraft };

export const ANSWER_LETTERS = ["A", "B", "C", "D"] as const;

export function emptyQuestion(): McQuestionDraft {
  return { question: "", answers: ["", "", "", ""], correctIndex: 0 };
}

/** Câu hỏi đã lưu của bài; chưa có câu nào thì trả một câu trống để có dòng nhập. */
export function questionsFromStarterCode(starterCode: string | undefined | null): McQuestionDraft[] {
  return multipleChoiceQuestionsOf(starterCode);
}

/** Câu thứ `index` (0-based) có lỗi gì; null khi hợp lệ. Backend không kiểm nội dung này nên form phải chặn. */
export function questionError(q: McQuestionDraft, index: number): string | null {
  if (!q.question.trim()) return `Câu ${index + 1}: hãy nhập nội dung câu hỏi.`;
  const blank = q.answers.findIndex((a) => !a.trim());
  if (blank >= 0) return `Câu ${index + 1}: hãy nhập đủ 4 đáp án (thiếu đáp án ${ANSWER_LETTERS[blank]}).`;
  return null;
}

/** Lỗi đầu tiên của cả bộ câu hỏi (cần ít nhất một câu); null khi hợp lệ. */
export function validateQuestions(questions: McQuestionDraft[]): string | null {
  if (questions.length === 0) return "Bài trắc nghiệm cần ít nhất một câu hỏi.";
  for (let i = 0; i < questions.length; i++) {
    const error = questionError(questions[i], i);
    if (error) return error;
  }
  return null;
}

function normalized(questions: McQuestionDraft[]) {
  return questions.map((q) => ({
    question: q.question.trim(),
    answers: q.answers.map((a) => a.trim()),
    correctIndex: q.correctIndex,
  }));
}

/** `starter_code` mới của bài trắc nghiệm (chuỗi JSON), đã bỏ khoảng trắng thừa. */
export function buildQuizStarterCode(questions: McQuestionDraft[]): string {
  return JSON.stringify({ type: "multiple_choice", questions: normalized(questions) });
}

/** Bộ câu hỏi hiện tại khác bộ đã lưu không (so theo nội dung đã chuẩn hoá). */
export function questionsChanged(saved: McQuestionDraft[], current: McQuestionDraft[]): boolean {
  return JSON.stringify(normalized(saved)) !== JSON.stringify(normalized(current));
}
