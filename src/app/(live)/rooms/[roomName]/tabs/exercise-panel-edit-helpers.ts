/**
 * Phần thuần của bảng giao bài trong phòng live (ExercisePanel): nhận ra loại bài, đọc lại cấu hình đã lưu để mở đúng
 * form khi sửa, và luật test case của bài code.
 *
 * Bài trắc nghiệm / tự luận không có cột "loại" riêng: loại nằm trong JSON của `starter_code` (`{type: 'essay'|'multiple_choice', ...}`),
 * cùng quy ước với màn làm bài của học viên (AssignmentWorkOverlay). Mọi thứ khác là bài code.
 */

export type ExerciseKind = 'code' | 'multiple_choice' | 'essay';

export interface McQuestionDraft {
  question: string;
  answers: [string, string, string, string];
  correctIndex: number;
}

export interface EssayConfig {
  minWords?: number;
  maxWords?: number;
}

function parseStarterConfig(starterCode: string | undefined | null): Record<string, unknown> | null {
  const trimmed = (starterCode ?? '').trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Loại bài theo `starter_code`: JSON `type` = essay / multiple_choice, còn lại là code (kể cả code mẫu không phải JSON). */
export function exerciseKindOf(starterCode: string | undefined | null): ExerciseKind {
  const type = parseStarterConfig(starterCode)?.type;
  if (type === 'essay') return 'essay';
  if (type === 'multiple_choice') return 'multiple_choice';
  return 'code';
}

function wordLimit(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function essayConfigOf(starterCode: string | undefined | null): EssayConfig {
  const config = parseStarterConfig(starterCode);
  return { minWords: wordLimit(config?.minWords), maxWords: wordLimit(config?.maxWords) };
}

function toFourAnswers(raw: unknown): [string, string, string, string] {
  const list = Array.isArray(raw) ? raw.map((a) => (typeof a === 'string' ? a : '')) : [];
  return [list[0] ?? '', list[1] ?? '', list[2] ?? '', list[3] ?? ''];
}

function questionDraft(q: Record<string, unknown>): McQuestionDraft {
  return {
    question: typeof q.question === 'string' ? q.question : '',
    answers: toFourAnswers(q.answers),
    correctIndex: typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0,
  };
}

/**
 * Câu hỏi của bài trắc nghiệm đã lưu. Bài cũ lưu một câu phẳng (`answers` + `correctIndex` ở gốc) vẫn đọc được.
 * Không có câu nào thì trả một câu trống để form có dòng để nhập.
 */
export function multipleChoiceQuestionsOf(starterCode: string | undefined | null): McQuestionDraft[] {
  const config = parseStarterConfig(starterCode);
  if (Array.isArray(config?.questions) && config.questions.length > 0) {
    return config.questions
      .filter((q): q is Record<string, unknown> => !!q && typeof q === 'object')
      .map(questionDraft);
  }
  if (config && Array.isArray(config.answers)) return [questionDraft(config)];
  return [{ question: '', answers: ['', '', '', ''], correctIndex: 0 }];
}

/** "HH:mm" theo giờ máy của giảng viên (ô hẹn giờ của form), rỗng khi bài không hẹn giờ. */
export function scheduleTimeOf(startTime: string | undefined | null): string {
  if (!startTime) return '';
  const date = new Date(startTime);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

interface TestCaseDraft {
  input: string;
  expected_output: string;
}

/** Test case đủ đầu vào và kết quả mong đợi: chỉ những dòng này được lưu (backend từ chối dòng thiếu). */
export function filledTestCases<T extends TestCaseDraft>(testCases: T[]): T[] {
  return testCases.filter((tc) => tc.input.trim() && tc.expected_output.trim());
}

/**
 * Backend không cho công bố bài code chưa có test case (400 ASSIGNMENT_NO_TEST_CASES) và không cho xoá test case cuối của bài đã
 * công bố, nên form code phải có ít nhất một test đủ hai ô trước khi lưu.
 */
export const CODE_NEEDS_TEST_CASE_MESSAGE = 'Bài code cần ít nhất một test case có đủ đầu vào và kết quả mong đợi.';
