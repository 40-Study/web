"use client";

/**
 * Hộp thoại xem bài nộp + nhập điểm/nhận xét của một học viên. Chỉ được mount khi đang mở, nên state của
 * form luôn khởi tạo lại từ điểm đã có của đúng học viên đó.
 */

import { useState } from "react";
import { formatScoreInput } from "@/lib/format-score-vi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  GRADE_MAX_SCORE,
  parseScoreInput,
  submissionText,
  type GradingRow,
} from "@/lib/submission-grading";
import {
  isGradingVerdict,
  isJudgeUnavailableVerdict,
  submissionVerdictLabel,
} from "@/lib/live-submission-verdict";
import { formatVnDateTime } from "@/lib/vn-datetime";

/** Ngày giờ hiển thị chung của app (QA7): "dd/MM/yyyy HH:mm" giờ Việt Nam, rỗng/hỏng thì "—". */
export function formatDateTime(iso: string | undefined): string {
  return formatVnDateTime(iso);
}

/**
 * Bài nộp muộn: học viên thấy điểm tự động đã trừ phạt ("80đ", "đã trừ 20%"), nên giảng viên cũng phải thấy đúng
 * con số đó. `score` của backend là điểm tự động (thang 100) SAU khi trừ `late_penalty_percent`.
 */
export function latePenaltyText(submission: { score: number; is_late?: boolean; late_penalty_percent?: number; verdict: string }): string {
  const penalty = submission.late_penalty_percent ?? 0;
  if (penalty <= 0) return "Nộp muộn.";
  const head = `Nộp muộn, bị trừ ${penalty}% điểm tự động.`;
  // Chỉ có điểm tự động khi máy chấm đã chấm xong: chưa chấm / chấm thủ công (`pending`, `running`) hay máy chấm
  // lỗi (`system_error`, bài không được tính) thì `score` không phải điểm sau phạt.
  const autoJudged = !isGradingVerdict(submission.verdict) && !isJudgeUnavailableVerdict(submission.verdict);
  return autoJudged ? `${head} Điểm tự động sau khi trừ: ${submission.score}/100.` : head;
}

interface Props {
  row: GradingRow;
  /** false khi bài tập chưa gắn lớp nào: sổ điểm tính theo lớp nên không có chỗ lưu điểm. */
  canGrade: boolean;
  isSaving: boolean;
  onClose: () => void;
  onSave: (input: { score: number; feedback: string }) => Promise<void>;
}

export function SubmissionGradeDialog({ row, canGrade, isSaving, onClose, onSave }: Props) {
  const { submission, grade } = row;
  const { late } = row;
  const [scoreText, setScoreText] = useState(grade ? formatScoreInput(grade.score) : "");
  const [feedback, setFeedback] = useState(grade?.feedback ?? "");
  const [scoreError, setScoreError] = useState<string | undefined>();
  // Điểm đã chấm giữ thang của chính nó (vd 85/100): chặn theo max_score của bản ghi, không ép thang 10, nếu không
  // sẽ không nhập được điểm trên 10 cho bản ghi như vậy. Chấm mới dùng thang mặc định của sổ điểm lớp.
  const maxScore = grade?.max_score && grade.max_score > 0 ? grade.max_score : GRADE_MAX_SCORE;

  const handleSave = async () => {
    const parsed = parseScoreInput(scoreText, maxScore);
    if (!parsed.ok) {
      setScoreError(parsed.message);
      return;
    }
    setScoreError(undefined);
    try {
      await onSave({ score: parsed.value, feedback: feedback.trim() });
      onClose();
    } catch {
      // Toast lỗi đã do hook hiện; giữ hộp thoại mở để giảng viên không mất nội dung đã nhập.
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Bài nộp của {row.studentName}</DialogTitle>
          <DialogDescription>
            Nộp lúc {formatDateTime(submission.created_at)}
            {row.attempts > 1 ? ` (lần nộp mới nhất trong ${row.attempts} lần)` : ""}
            {late ? " · Nộp muộn" : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Bài làm ({submission.language})
            </p>
            <pre
              data-testid="submission-code"
              className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3 text-xs"
            >
              {submissionText(submission) || "(bài nộp trống)"}
            </pre>
          </div>

          <p className="text-sm text-muted-foreground">
            Kết quả chạy tự động: <span className="font-medium text-foreground">{submissionVerdictLabel(submission.verdict)}</span>
            {submission.total_test_cases > 0
              ? ` · ${submission.test_cases_passed}/${submission.total_test_cases} test`
              : ""}
            . Đây chỉ là gợi ý, điểm chính thức là điểm bạn nhập bên dưới.
          </p>

          {late && (
            <p
              data-testid="submission-late-penalty"
              className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
            >
              {latePenaltyText(submission)}
            </p>
          )}

          {canGrade ? (
            <div className="space-y-3 rounded-lg border p-3">
              <Input
                label={`Điểm (thang ${maxScore})`}
                inputMode="decimal"
                value={scoreText}
                onChange={(e) => setScoreText(e.target.value)}
                error={scoreError}
                placeholder="Ví dụ 8,5"
              />
              <Textarea
                label="Nhận xét cho học viên"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                rows={4}
              />
              {grade && (
                <p className="text-xs text-muted-foreground">
                  Đã chấm bởi {grade.graded_by_name || "người chấm không rõ"} lúc {formatDateTime(grade.graded_at)}.
                  Lưu lại sẽ ghi bạn là người chấm mới.
                </p>
              )}
            </div>
          ) : (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              Bài tập này chưa gắn với lớp nào nên chưa có sổ điểm để lưu điểm.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {canGrade ? "Huỷ" : "Đóng"}
          </Button>
          {canGrade && (
            <Button onClick={handleSave} isLoading={isSaving}>
              Lưu điểm
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
