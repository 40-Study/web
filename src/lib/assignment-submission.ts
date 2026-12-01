/**
 * Trạng thái bài nộp của chính học viên trên danh sách "Bài tập của tôi" (QA5 S5-02).
 * Nguồn: `my_submission` trong item của `GET /assignments` (backend cũ không trả: coi như chưa nộp).
 */

import type { MySubmissionSummary } from "@/services/assignment.service";
import { formatScoreOutOf } from "@/lib/format-score-vi";

export function hasSubmitted(a: { my_submission?: MySubmissionSummary | null }): boolean {
  return !!a.my_submission;
}

/** "Đã chấm 9/10" khi đã có điểm, "Đã nộp" khi đang chờ chấm; `null` khi chưa nộp. */
export function submissionLabel(sub: MySubmissionSummary | null | undefined): string | null {
  if (!sub) return null;
  if (typeof sub.score !== "number") return "Đã nộp";
  return `Đã chấm ${formatScoreOutOf(sub.score, sub.max_score)}`;
}
