"use client";

import { useMemo } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ClipboardCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { RetryButton } from "@/components/common/retry-button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { useMyAssignmentList } from "@/hooks/queries/use-my-assignment-list";
import { useVnNow } from "@/hooks/use-vn-now";
import { isPastDue } from "@/lib/assignment-status";
import { dueAssignments, dueTime } from "@/lib/student-today-items";
import { relativeDayLabel } from "@/lib/teacher-class-date-label";
import { toVnWallClock } from "@/lib/teacher-schedule-events";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

/** Số bài hiện trong widget; còn lại dẫn sang trang Bài tập. */
const LIMIT = 4;

/**
 * Nội dung widget "Bài tập cần làm" (khung `Widget` do trang chủ dựng): bài đang mở chưa nộp, quá hạn còn nộp muộn lên
 * đầu, mỗi dòng có hạn ("Hôm nay 22:04", "T6 11/12 22:04"). Trống thì một câu ngắn, không hiện số 0.
 *
 * `reportStale`: refetch nền lỗi mà còn cache thì widget tự hiện "Thử lại". Trang chủ tắt (false) vì `StaleDataNotice`
 * cấp trang đã báo query này (cùng khoá cache): mỗi query lỗi chỉ có MỘT nút "Thử lại" (Q10 #148 M3).
 */
export function StudentDueAssignmentsList({ reportStale = true }: { reportStale?: boolean }) {
  const { realNow, vnNow } = useVnNow();
  const { data, isPending, isError, refetch } = useMyAssignmentList();
  const due = useMemo(() => dueAssignments(data ?? [], realNow), [data, realNow]);

  if (isPending) return <SectionSkeleton kind="list" count={2} label="Đang tải bài tập" />;
  if (isError && !data) {
    return (
      <p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        Chưa tải được bài tập.
        <RetryButton
          asLink
          onRetry={() => refetch()}
          className="min-h-[44px] font-medium text-primary-600 underline sm:min-h-0 dark:text-primary-400"
        />
      </p>
    );
  }
  if (due.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <ClipboardCheck className="h-4 w-4 text-green-600 dark:text-green-400" aria-hidden="true" />
        Bạn đã làm hết bài đang mở.
      </p>
    );
  }

  const shown = due.slice(0, LIMIT);
  return (
    <div>
      {/* Refetch nền lỗi mà còn danh sách cache: giữ danh sách + "Thử lại". */}
      {reportStale && isError && <StaleDataNotice resourceLabel="bài tập" onRetry={() => refetch()} className="mb-3" />}
      <ul className="divide-y">
        {shown.map((a) => {
          const overdue = isPastDue(a, realNow);
          const t = dueTime(a);
          const dueAt = t === null ? null : toVnWallClock(new Date(t));
          return (
            <li key={a.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words text-sm font-medium text-foreground sm:line-clamp-1">{a.title}</p>
                <p className={overdue ? "text-xs font-medium text-orange-700 dark:text-orange-400" : "text-xs text-muted-foreground"}>
                  {overdue
                    ? "Quá hạn, còn nộp muộn"
                    : dueAt
                      ? `Hạn ${relativeDayLabel(dueAt, vnNow)} ${format(dueAt, "HH:mm")}`
                      : "Không có hạn"}
                </p>
              </div>
              {overdue && <Badge variant="warning">Quá hạn</Badge>}
            </li>
          );
        })}
      </ul>
      {due.length > LIMIT && (
        <Link href="/my-assignments" className="mt-3 inline-flex min-h-[44px] items-center text-sm sm:min-h-0 font-medium text-primary-600 hover:underline dark:text-primary-400">
          + {due.length - LIMIT} bài nữa
        </Link>
      )}
    </div>
  );
}
