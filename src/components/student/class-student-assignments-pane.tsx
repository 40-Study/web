"use client";

import Link from "next/link";
import { format } from "date-fns";
import { QueryState } from "@/components/common/query-state";
import { Badge } from "@/components/ui/badge";
import { useMyAssignmentList } from "@/hooks/queries/use-my-assignment-list";
import { isPastDue } from "@/lib/assignment-status";
import { submissionLabel } from "@/lib/assignment-submission";
import { dueTime } from "@/lib/student-today-items";
import { relativeDayLabel } from "@/lib/teacher-class-date-label";
import { toVnWallClock } from "@/lib/teacher-schedule-events";
import type { Assignment } from "@/services/livestream-classroom.service";
import { groupClassAssignments } from "./class-student-model";

function dueLabel(a: Assignment, vnNow: Date): string {
  const t = dueTime(a);
  if (t === null) return "Không có hạn";
  const due = toVnWallClock(new Date(t));
  return `Hạn ${relativeDayLabel(due, vnNow)} ${format(due, "HH:mm")}`;
}

function Group({ title, items, render }: { title: string; items: Assignment[]; render: (a: Assignment) => React.ReactNode }) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-1.5">
      <h3 className="text-sm font-semibold text-foreground">
        {title} <span className="font-normal text-muted-foreground">({items.length})</span>
      </h3>
      <ul className="divide-y rounded-2xl border bg-card">
        {items.map((a) => (
          <li key={a.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 break-words text-sm font-medium text-foreground">{a.title}</p>
              {render(a)}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Bài tập của MỘT lớp (lọc `/me/assignments` theo `class_id`, chung cache với trang Bài tập): cần làm (quá hạn còn nộp
 * muộn có nhãn), đã nộp (kèm điểm nếu đã chấm), chưa mở, đã đóng. Làm bài ở trang Bài tập.
 */
export function ClassStudentAssignmentsPane({ classId, realNow, vnNow }: { classId: string; realNow: Date; vnNow: Date }) {
  const query = useMyAssignmentList();
  const groups = groupClassAssignments(query.data ?? [], classId, realNow);
  const total = groups.todo.length + groups.submitted.length + groups.upcoming.length + groups.closed.length;

  return (
    <div className="space-y-5">
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        hasData={query.data !== undefined}
        onRetry={() => query.refetch()}
        isEmpty={total === 0}
        emptyTitle="Lớp chưa có bài tập nào."
        emptyDescription="Bài giảng viên giao cho lớp sẽ hiện ở đây."
      >
        <div className="space-y-5">
          <Group
            title="Cần làm"
            items={groups.todo}
            render={(a) =>
              isPastDue(a, realNow) ? (
                <div className="mt-0.5 flex items-center gap-2 text-xs font-medium text-orange-700 dark:text-orange-400">
                  Quá hạn, còn nộp muộn <Badge variant="warning">Quá hạn</Badge>
                </div>
              ) : (
                <p className="mt-0.5 text-xs text-muted-foreground">{dueLabel(a, vnNow)}</p>
              )
            }
          />
          <Group
            title="Đã nộp"
            items={groups.submitted}
            render={(a) => <p className="mt-0.5 text-xs text-green-700 dark:text-green-400">{submissionLabel(a.my_submission)}</p>}
          />
          <Group title="Chưa mở" items={groups.upcoming} render={() => <p className="mt-0.5 text-xs text-muted-foreground">Chưa tới giờ mở bài</p>} />
          <Group title="Đã đóng" items={groups.closed} render={() => <p className="mt-0.5 text-xs text-muted-foreground">Đã hết hạn nộp</p>} />
        </div>
      </QueryState>
      <Link
        href="/my-assignments"
        className="inline-flex min-h-[44px] items-center text-sm font-medium text-primary-600 hover:underline sm:min-h-0 dark:text-primary-400"
      >
        Làm bài ở trang Bài tập
      </Link>
    </div>
  );
}
