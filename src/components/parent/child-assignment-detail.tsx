"use client";

import { ArrowLeft, Loader2, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChildAssignmentDetail } from "@/hooks/queries/use-parent-dashboard";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { submissionVerdictLabel } from "@/lib/live-submission-verdict";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { ChildSectionError } from "./child-section-error";
import { formatScoreOutOf } from "@/lib/format-score-vi";

/** Nhãn trạng thái dòng bài tập của backend (not_started, in_progress, completed, overdue). */
export const CHILD_ASSIGNMENT_STATUS_LABEL: Record<string, string> = {
  not_started: "Chưa nộp",
  in_progress: "Đã nộp, chưa xong",
  completed: "Hoàn thành",
  overdue: "Quá hạn, chưa nộp",
};

/**
 * G8: chi tiết một bài tập của con (GET /parent/children/:id/assignments/:assignmentId). Không có test case hay code
 * của con (backend cố ý bỏ). Điểm/nhận xét null = chưa chấm, hoặc phụ huynh bị tắt quyền xem điểm.
 */
export function ChildAssignmentDetail({
  childId,
  assignmentId,
  canViewGrades,
  onBack,
}: {
  childId: string;
  assignmentId: string;
  canViewGrades: boolean;
  onBack: () => void;
}) {
  const { data, isLoading, isError, refetch } = useChildAssignmentDetail(childId, assignmentId);

  const back = (
    <Button
      type="button"
      variant="ghost"
      onClick={onBack}
      className="mb-3 h-auto gap-1 p-0 text-sm font-normal text-muted-foreground hover:bg-transparent hover:text-primary-600 dark:text-gray-400"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
      Danh sách bài tập
    </Button>
  );

  if (isLoading) {
    return (
      <div>
        {back}
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div>
        {back}
        {isError ? (
          <ChildSectionError label="chi tiết bài tập" onRetry={() => refetch()} />
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">Không tìm thấy bài tập.</p>
        )}
      </div>
    );
  }

  const sub = data.submission;
  return (
    <div className="space-y-4">
      <div>
        {back}
        {isError && <StaleDataNotice resourceLabel="chi tiết bài tập" onRetry={() => refetch()} />}
        <h2 className="text-lg font-semibold text-foreground dark:text-gray-100">{data.title}</h2>
        <p className="text-sm text-muted-foreground dark:text-gray-400">
          {[data.class_name, data.teacher_name ? `GV ${data.teacher_name}` : null].filter(Boolean).join(" · ")}
        </p>
        <p className="mt-1 text-sm text-foreground/85 dark:text-gray-300">
          {CHILD_ASSIGNMENT_STATUS_LABEL[data.status] ?? data.status}
          {data.due_date && <> · Hạn nộp {formatVnDateTime(data.due_date)}</>}
        </p>
      </div>

      {data.description && (
        <section aria-labelledby="assignment-desc-heading">
          <h3 id="assignment-desc-heading" className="mb-1 text-sm font-semibold text-foreground dark:text-gray-200">
            Đề bài
          </h3>
          <p className="whitespace-pre-line text-sm text-foreground/85 dark:text-gray-300">{data.description}</p>
        </section>
      )}

      {data.attachments.length > 0 && (
        <ul className="space-y-1 text-sm">
          {data.attachments.map((f) => (
            <li key={f.url}>
              <a
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary-600 hover:underline dark:text-primary-400"
              >
                <Paperclip className="h-4 w-4" aria-hidden />
                {f.name}
              </a>
            </li>
          ))}
        </ul>
      )}

      <section
        aria-labelledby="assignment-result-heading"
        className="rounded-lg border border-border/70 p-3 dark:border-gray-800"
      >
        <h3 id="assignment-result-heading" className="mb-2 text-sm font-semibold text-foreground dark:text-gray-200">
          Bài nộp gần nhất
        </h3>
        {!sub ? (
          <p className="text-sm text-muted-foreground dark:text-gray-400">Con chưa nộp bài này.</p>
        ) : (
          <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground dark:text-gray-400">Nộp lúc</dt>
            <dd className="text-foreground dark:text-gray-100">{formatVnDateTime(sub.submitted_at)}</dd>
            <dt className="text-muted-foreground dark:text-gray-400">Kết quả chấm</dt>
            <dd className="text-foreground dark:text-gray-100">{submissionVerdictLabel(sub.status)}</dd>
            <dt className="text-muted-foreground dark:text-gray-400">Điểm</dt>
            <dd className="text-foreground dark:text-gray-100">
              {!canViewGrades
                ? "Bạn chưa được cấp quyền xem điểm"
                : sub.score === null
                  ? "Chưa chấm điểm"
                  : formatScoreOutOf(sub.score, sub.max_score)}
            </dd>
            {canViewGrades && sub.feedback && (
              <>
                <dt className="text-muted-foreground dark:text-gray-400">Nhận xét</dt>
                <dd className="whitespace-pre-line text-foreground dark:text-gray-100">{sub.feedback}</dd>
              </>
            )}
          </dl>
        )}
      </section>
    </div>
  );
}
