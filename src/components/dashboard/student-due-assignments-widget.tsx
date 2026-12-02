"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ClipboardCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { isPastDue } from "@/lib/assignment-status";
import { dueAssignments } from "@/lib/student-today-items";
import { relativeDayLabel } from "@/lib/teacher-class-date-label";
import { toVnWallClock } from "@/lib/teacher-schedule-events";
import { useMyAssignmentList } from "./student-today-widget";

/** Số bài hiện trong widget; còn lại dẫn sang trang Bài tập. */
const LIMIT = 4;

/**
 * Nội dung widget "Bài tập cần làm" (khung `Widget` do trang chủ dựng): bài đang mở chưa nộp, quá hạn còn nộp muộn lên
 * đầu, mỗi dòng có hạn ("Hôm nay 22:04", "T6 11/12 22:04"). Trống thì một câu ngắn, không hiện số 0.
 */
export function StudentDueAssignmentsList() {
  const [realNow] = useState(() => new Date());
  const [vnNow] = useState(() => toVnWallClock(new Date()));
  const { data, isPending, isError, refetch } = useMyAssignmentList();
  const due = useMemo(() => dueAssignments(data ?? [], realNow), [data, realNow]);

  if (isPending) return <p className="text-sm text-muted-foreground">Đang tải bài tập…</p>;
  if (isError && !data) {
    return (
      <p className="text-sm text-muted-foreground">
        Chưa tải được bài tập.{" "}
        <button type="button" onClick={() => refetch()} className="font-medium text-primary-600 underline dark:text-primary-400">
          Thử lại
        </button>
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
      {isError && <StaleDataNotice resourceLabel="bài tập" onRetry={() => refetch()} className="mb-3" />}
      <ul className="divide-y">
        {shown.map((a) => {
          const overdue = isPastDue(a, realNow);
          const dueAt = a.end_time ? toVnWallClock(new Date(a.end_time)) : null;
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
        <Link href="/my-assignments" className="mt-3 inline-block text-sm font-medium text-primary-600 hover:underline dark:text-primary-400">
          + {due.length - LIMIT} bài nữa
        </Link>
      )}
    </div>
  );
}
