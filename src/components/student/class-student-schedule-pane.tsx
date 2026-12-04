"use client";

import { useMemo } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { QueryState } from "@/components/common/query-state";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { relativeDayLabel, timeRangeLabel } from "@/lib/teacher-class-date-label";
import { upcomingRange } from "@/lib/student-today-items";
import { classUpcomingSessions, sessionTitleInClass, type ClassSessionItem } from "./class-student-model";

/** "Hôm nay 02/12", "Ngày mai 03/12", "T7 05/12" (nhãn ngày xa đã có sẵn ngày). */
function dayHeading(day: Date, vnNow: Date) {
  const label = relativeDayLabel(day, vnNow);
  return /\d/.test(label) ? label : `${label} ${format(day, "dd/MM")}`;
}

/** Buổi của lớp trong 7 ngày tới, theo ngày. Cùng thời khoá biểu (hôm nay..+7) với trang chủ và thẻ lớp. */
export function ClassStudentSchedulePane({ classId, className, vnNow }: { classId: string; className: string; vnNow: Date }) {
  const range = useMemo(() => upcomingRange(vnNow), [vnNow]);
  const timetable = useMyTimetableEntries(range);
  const sessions = timetable.data
    ? classUpcomingSessions(timetable.data.entries, timetable.data.cancelled ?? [], classId, vnNow)
    : [];

  const byDay = new Map<string, ClassSessionItem[]>();
  for (const s of sessions) {
    const key = format(s.start, "yyyy-MM-dd");
    byDay.set(key, [...(byDay.get(key) ?? []), s]);
  }

  return (
    <div className="space-y-4">
      <QueryState
        isLoading={timetable.isLoading}
        isError={timetable.isError}
        hasData={timetable.data !== undefined}
        onRetry={() => timetable.refetch()}
        isEmpty={sessions.length === 0}
        emptyTitle="Lớp không có buổi nào trong 7 ngày tới."
        emptyDescription="Buổi xa hơn xem ở trang Lịch học."
      >
        <ol className="space-y-4">
          {[...byDay.entries()].map(([key, items]) => (
            <li key={key}>
              <h3 className="mb-1.5 text-sm font-semibold text-foreground">
                {dayHeading(items[0].start, vnNow)}
              </h3>
              <ul className="divide-y rounded-2xl border bg-card">
                {items.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-3 text-sm">
                    <span className="w-24 shrink-0 font-medium tabular-nums text-foreground">{timeRangeLabel(s.start, s.end)}</span>
                    <span className="min-w-0 flex-1 break-words text-foreground">{sessionTitleInClass(s.title, className)}</span>
                    {s.detail && <span className="text-xs text-muted-foreground">{s.detail}</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </QueryState>
      <Link href="/schedule" className="inline-flex min-h-[44px] items-center text-sm font-medium text-primary-600 hover:underline sm:min-h-0 dark:text-primary-400">
        Xem toàn bộ lịch học
      </Link>
    </div>
  );
}
