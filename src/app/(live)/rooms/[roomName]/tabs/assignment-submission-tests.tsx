'use client';

/**
 * Kết quả từng test của bài nộp bài tập lớp, dùng lại bảng test của bài học/cuộc thi (CodeJudgeResult).
 * Backend trả `tests` theo bộ verdict của bài tập lớp (chữ thường, vd. `time_limit_exceeded`); bảng test dùng
 * bộ verdict của Judge0 (ACCEPTED, TIME_LIMIT...) nên đổi tên trước. Test ẩn chỉ có số thứ tự và verdict.
 */
import { CodeJudgeResult } from '@/components/code-workspace/code-judge-result';
import type { SubmissionResponseDTO } from '@/services/submission.service';

const VERDICT_TO_JUDGE_STATUS: Record<string, string> = {
  accepted: 'ACCEPTED',
  wrong_answer: 'WRONG_ANSWER',
  time_limit_exceeded: 'TIME_LIMIT',
  memory_limit_exceeded: 'MEMORY_LIMIT',
  compilation_error: 'COMPILATION_ERROR',
  runtime_error: 'RUNTIME_ERROR',
};

export const judgeStatusOf = (verdict: string) => VERDICT_TO_JUDGE_STATUS[verdict] ?? verdict;

type Submission = Pick<SubmissionResponseDTO, 'id' | 'assignment_id' | 'language' | 'verdict' | 'score' | 'test_cases_passed' | 'total_test_cases' | 'execution_time' | 'memory_used' | 'created_at' | 'tests' | 'compile_output'>;

export default function AssignmentSubmissionTests({ submission }: { submission: Submission }) {
  if (!submission.tests?.length) return null;
  const compileErrorShownAbove = submission.verdict === 'compilation_error' && !!submission.compile_output?.trim();
  return (
    // Màn làm bài luôn nền tối: lớp `dark` cho bảng test dùng token màu tối dù trang đang ở chế độ sáng.
    <div className="dark" data-testid="assignment-submission-tests" style={{ padding: '0.5rem 1rem', maxHeight: '260px', overflow: 'auto', flexShrink: 0, color: 'hsl(var(--foreground))' }}>
      <CodeJudgeResult
        hideSummary
        result={{
          id: submission.id,
          problem_id: submission.assignment_id,
          language: submission.language,
          status: judgeStatusOf(submission.verdict),
          score: submission.score,
          max_score: 100,
          passed: submission.test_cases_passed,
          total: submission.total_test_cases,
          execution_time_ms: submission.execution_time,
          memory_used_kb: submission.memory_used,
          created_at: submission.created_at,
          tests: submission.tests.map((t) => ({
            ...t,
            status: judgeStatusOf(t.status),
            // Lỗi biên dịch đã hiện một lần ở banner (`compile_output`); không lặp lại ở từng test.
            error: compileErrorShownAbove ? undefined : t.error,
          })),
        }}
      />
    </div>
  );
}
