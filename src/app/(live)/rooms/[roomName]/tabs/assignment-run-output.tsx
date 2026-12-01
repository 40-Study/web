'use client';

/**
 * Tab "Output" của lượt Chạy thử trong màn làm bài tập lớp.
 *
 * `POST /submissions/run-custom` trả `{output, verdict, error?}`. Trước đây chỉ in `output`, nên một lượt quá
 * thời gian (`time_limit_exceeded`, output rỗng) hiện "(không có kết quả in ra)" như thể chương trình chạy xong.
 * Giờ verdict khác `accepted` được ghi rõ phía trên, kèm stderr/thông báo biên dịch nếu có.
 */
import { submissionVerdictLabel } from '@/lib/live-submission-verdict';
import type { SubmissionResult } from '@/lib/meet/types-assignment';

export const EMPTY_RUN_OUTPUT = '(không có kết quả in ra)';

const preStyle = {
  margin: 0,
  fontSize: '0.78rem',
  fontFamily: 'monospace',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-all',
} as const;

export default function AssignmentRunOutput({ results }: { results: SubmissionResult }) {
  const output = results.output ?? results.stdout ?? '';
  const verdict = typeof results.verdict === 'string' ? results.verdict : '';
  // `accepted` ở lượt chạy thử chỉ nghĩa là chạy hết không lỗi (không có đáp án để so), nên không cần dòng verdict.
  const failed = verdict !== '' && verdict !== 'accepted';

  // Lỗi của chính request (mạng, 4xx, máy chấm hỏng): không có verdict, chỉ có câu lỗi.
  if (!verdict && results.error) {
    return <pre style={{ ...preStyle, color: '#ff5252' }}>{results.error}</pre>;
  }

  return (
    <div>
      {failed && (
        <p
          data-testid="assignment-run-verdict"
          style={{ margin: '0 0 0.5rem', fontSize: '0.78rem', fontWeight: 700, color: '#ff5252' }}
        >
          Kết quả chạy thử: {submissionVerdictLabel(verdict)}
        </p>
      )}
      {results.error && <pre style={{ ...preStyle, color: '#ff5252', marginBottom: '0.5rem' }}>{results.error}</pre>}
      {(output || !failed) && (
        <pre style={{ ...preStyle, color: 'rgba(255,255,255,0.85)' }}>{output || EMPTY_RUN_OUTPUT}</pre>
      )}
    </div>
  );
}
