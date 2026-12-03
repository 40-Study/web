"use client";

import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { assignmentTypeLabel, difficultyLabel } from "@/lib/display-labels";
import type { ChildAssignment, ChildAssignmentsResponse } from "@/services/parent-dashboard.service";
import {
  CHILD_ASSIGNMENT_STATE_CLASS,
  CHILD_ASSIGNMENT_STATE_LABEL,
  childAssignmentState,
  isUnfinishedSubmission,
} from "./child-assignments";
import { formatVnDate } from "@/lib/vn-datetime";
import { ChildSectionError } from "./child-section-error";
import { ChildPermissionDeniedNote, isChildPermissionDenied } from "./child-permission-denied-note";
import { StaleDataNotice } from "@/components/common/stale-data-notice";

/** "3/3 TC" là số test case, phụ huynh không hiểu (QA-B-26): ghi thành câu. */
function resultText(a: ChildAssignment): string | null {
  if (a.total_test_cases <= 0) return null;
  return `Đạt ${a.test_cases_passed}/${a.total_test_cases} bài kiểm tra`;
}

/**
 * Tab "Bài tập" của trang chi tiết con. QA-B-23: trước đây mọi bài chưa `completed` đều hiện "Đang làm" màu
 * vàng, kể cả bài quá hạn chưa nộp; trạng thái nay đi qua `childAssignmentState` (cùng hàm với trang chủ và
 * tab Tổng quan). Ô thống kê vẫn lấy `stats` của backend vì nó đếm trên TOÀN BỘ bài (danh sách chỉ là trang
 * đầu), và backend dùng cùng quy tắc: đã nộp thì không bao giờ quá hạn.
 */
export function ChildAssignmentsTab({
  data,
  isLoading,
  isError = false,
  error,
  onRetry,
  showStaleNotice = true,
  onSelect,
  emptyText = "Chưa có bài tập nào",
}: {
  /** Câu khi danh sách rỗng (vd. đang lọc theo trạng thái). */
  emptyText?: string;
  /** Có thì mỗi dòng là nút mở chi tiết bài tập (G8). */
  onSelect?: (assignmentId: string) => void;
  data: ChildAssignmentsResponse | undefined;
  isLoading: boolean;
  /** Q8-PG-05: API lỗi không được đọc thành "Chưa có bài tập nào". */
  isError?: boolean;
  /** Lỗi của query: 403 "con tắt quyền xem tiến độ" hiện lời giải thích thay cho lỗi tải + "Thử lại". */
  error?: unknown;
  onRetry?: () => unknown;
  /** false khi trang cha đã dựng MỘT thông báo "dữ liệu cũ" cấp trang (Q10 #148 M3). */
  showStaleNotice?: boolean;
}) {
  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }
  if (isChildPermissionDenied(error)) return <ChildPermissionDeniedNote permission="progress" />;
  if (isError && !data && onRetry) return <ChildSectionError label="danh sách bài tập" onRetry={onRetry} />;
  const stats = data?.stats;
  const assignments = data?.assignments ?? [];
  const now = Date.now();
  const submitted = splitSubmitted(assignments, stats?.total_assignments, now);

  return (
    <div>
      {/* Q10 #148 H1: refetch nền lỗi mà còn dữ liệu cache thì giữ nguyên + báo "Thử lại" (không nuốt lỗi âm thầm). */}
      {showStaleNotice && isError && data && onRetry && <StaleDataNotice resourceLabel="danh sách bài tập" onRetry={onRetry} />}
      {stats && (
        <>
          <p className="mb-2 text-sm text-muted-foreground">Tổng {stats.total_assignments} bài tập</p>
          <div className={cn("grid grid-cols-2 gap-3 mb-6", submitted ? "md:grid-cols-5" : "md:grid-cols-4")}>
            <StatCell value={stats.completed} label="Hoàn thành" tone="bg-green-50 text-green-700" />
            {/* Q5-PG-13: "Chờ chấm" là việc của giảng viên. "Cần chú ý" (không phải "Cần làm lại": có cả bài lỗi chấm)
                là đúng tên và đúng nhóm trên tab Tổng quan / trang chủ. */}
            {submitted ? (
              <>
                <StatCell value={submitted.awaiting} label="Chờ chấm" tone="bg-blue-50 text-blue-600" />
                <StatCell value={submitted.retry} label="Cần chú ý" tone="bg-amber-50 text-amber-700" />
              </>
            ) : (
              <StatCell value={stats.in_progress} label="Đã nộp, chưa xong" tone="bg-blue-50 text-blue-600" />
            )}
            <StatCell value={stats.not_started} label="Chưa nộp" tone="bg-muted/50 text-foreground/85" />
            <StatCell value={stats.overdue} label="Quá hạn, chưa nộp" tone="bg-red-50 text-red-700" />
          </div>
        </>
      )}

      {assignments.length === 0 ? (
        <p className="text-center text-muted-foreground py-4">{emptyText}</p>
      ) : (
        <ul className="space-y-2" data-testid="child-assignment-list">
          {assignments.map((a) => {
            const state = childAssignmentState(a, now);
            const result = state === "completed" || state === "needs_retry" ? resultText(a) : null;
            const content = (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{a.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {/* /parent/children/:id/assignments không trả class_name — chỉ hiện khi có */}
                      {a.class_name && <>{a.class_name} | </>}
                      {[assignmentTypeLabel(a.type), difficultyLabel(a.difficulty)].filter(Boolean).join(" | ")}
                    </p>
                    {a.due_date && (
                      <p className="text-xs text-muted-foreground">
                        Hạn nộp {formatVnDate(a.due_date)}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={cn("text-sm font-medium", CHILD_ASSIGNMENT_STATE_CLASS[state])}>
                      {CHILD_ASSIGNMENT_STATE_LABEL[state]}
                    </span>
                    {result && <p className="text-xs text-muted-foreground">{result}</p>}
                    <p className="text-xs text-muted-foreground">{a.submission_count} lần nộp</p>
                  </div>
                </div>
            );
            return onSelect ? (
              <li key={a.id}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onSelect(a.id)}
                  className="block h-auto w-full whitespace-normal rounded-lg border p-3 text-left text-base font-normal hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900"
                >
                  {content}
                </Button>
              </li>
            ) : (
              <li key={a.id} className="p-3 rounded-lg border">
                {content}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Q5-PG-13: `stats.in_progress` của backend gộp "chờ giảng viên chấm" với "chưa đạt / lỗi chấm", nên ô
 * "Đã nộp, chưa xong" đọc như con đang tụt lại. Tách hai nhóm theo cùng hàm trạng thái với danh sách. Chỉ
 * tách được khi danh sách đã chứa TOÀN BỘ bài (danh sách là trang đầu); thiếu thì trả null và giữ ô gộp
 * của backend thay vì in số sai.
 */
function splitSubmitted(
  assignments: ChildAssignment[],
  total: number | undefined,
  now: number,
): { awaiting: number; retry: number } | null {
  if (total === undefined || assignments.length < total) return null;
  let awaiting = 0;
  let retry = 0;
  for (const a of assignments) {
    const state = childAssignmentState(a, now);
    // Ô theo ĐÚNG nhóm "Cần chú ý" của splitAssignmentsByDeadline (cùng `isUnfinishedSubmission`): bài lỗi chấm
    // nằm ở nhóm đó thì ô cũng đếm ở đó, không đếm vào "Chờ chấm" (review L4).
    if (state === "awaiting_grade") awaiting++;
    else if (isUnfinishedSubmission(state)) retry++;
  }
  return { awaiting, retry };
}

function StatCell({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className={cn("text-center p-3 rounded-lg", tone)}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
