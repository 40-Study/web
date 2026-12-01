'use client';

/**
 * Kết quả bài nộp code ngay dưới editor: đang chấm, đã có verdict, hay máy chấm không sẵn sàng.
 */
import {
  JUDGE_UNAVAILABLE_SUBMIT_AGAIN_MESSAGE,
  isGradingVerdict,
  isJudgeUnavailableVerdict,
  submissionVerdictLabel,
} from '@/lib/live-submission-verdict';

interface Props {
  submission: {
    verdict?: unknown;
    test_cases_passed?: number;
    total_test_cases?: number;
    /** Thông báo của trình biên dịch / lỗi khi chạy (trường tuỳ chọn, backend cũ không trả). */
    compile_output?: unknown;
    error?: unknown;
  } | null;
  /** Hết thời gian hỏi trạng thái mà backend vẫn đang chấm. */
  timedOut: boolean;
  /** C11: bài chấm thủ công, `pending` nghĩa là chờ giảng viên chứ không phải máy chấm. */
  manualGrading?: boolean;
}

const TONES = {
  neutral: { color: 'rgba(255,255,255,0.75)', background: 'rgba(255,255,255,0.05)' },
  success: { color: '#00c864', background: 'rgba(0,200,100,0.1)' },
  warning: { color: '#ffb020', background: 'rgba(255,176,32,0.1)' },
  danger: { color: '#ff6352', background: 'rgba(255,99,82,0.1)' },
} as const;

function describe(submission: NonNullable<Props['submission']>, timedOut: boolean, manualGrading: boolean): { text: string; tone: keyof typeof TONES } {
  const verdict = String(submission.verdict);
  if (manualGrading && isGradingVerdict(verdict)) {
    return { text: 'Đã nộp. Bài đang chờ giảng viên chấm thủ công.', tone: 'neutral' };
  }
  if (isGradingVerdict(verdict)) {
    return timedOut
      ? { text: 'Đang chấm, kiểm tra lại sau.', tone: 'neutral' }
      : { text: 'Đang chấm bài...', tone: 'neutral' };
  }
  if (isJudgeUnavailableVerdict(verdict)) {
    return { text: JUDGE_UNAVAILABLE_SUBMIT_AGAIN_MESSAGE, tone: 'warning' };
  }
  const total = submission.total_test_cases ?? 0;
  const tests = total > 0 ? ` · ${submission.test_cases_passed ?? 0}/${total} test đạt` : '';
  return {
    text: `Kết quả: ${submissionVerdictLabel(verdict)}${tests}`,
    tone: verdict === 'accepted' ? 'success' : 'danger',
  };
}

/** Lỗi biên dịch/khi chạy của bài nộp đã chấm xong, để học viên biết sai ở đâu (như bài học, cuộc thi). */
export function submissionErrorDetail(submission: NonNullable<Props['submission']>): string {
  const verdict = String(submission.verdict);
  if (verdict === 'accepted' || isGradingVerdict(verdict) || isJudgeUnavailableVerdict(verdict)) return '';
  for (const value of [submission.compile_output, submission.error]) {
    if (typeof value === 'string' && value.trim()) return value.trimEnd();
  }
  return '';
}

export default function LiveSubmissionVerdictBanner({ submission, timedOut, manualGrading = false }: Props) {
  if (!submission || typeof submission.verdict !== 'string') return null;
  const { text, tone } = describe(submission, timedOut, manualGrading);
  const detail = manualGrading ? '' : submissionErrorDetail(submission);
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="live-submission-verdict"
      style={{
        ...TONES[tone],
        borderTop: '1px solid rgba(255,255,255,0.07)',
        padding: '0.5rem 1rem',
        fontSize: '0.78rem',
        fontWeight: 600,
        flexShrink: 0,
      }}
    >
      {text}
      {detail && (
        <pre
          data-testid="live-submission-error-detail"
          style={{
            margin: '0.4rem 0 0',
            maxHeight: '160px',
            overflow: 'auto',
            fontSize: '0.72rem',
            fontWeight: 400,
            fontFamily: 'monospace',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            color: '#ffb4a8',
          }}
        >
          {detail}
        </pre>
      )}
    </div>
  );
}
