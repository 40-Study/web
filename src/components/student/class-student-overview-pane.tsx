"use client";

import { Button } from "@/components/ui/button";
import { useMemo } from "react";
import Link from "next/link";
import { CalendarClock, ClipboardList, GraduationCap, Radio, User, UserCheck } from "lucide-react";
import { summarizeAttendances } from "@/components/attendance/attendance-stats";
import { TodaySessions } from "@/components/common/today-sessions";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useMyAssignmentList } from "@/hooks/queries/use-my-assignment-list";
import { useAllMyAttendances } from "@/hooks/queries/use-sessions";
import { relativeDayLabel, timeRangeLabel } from "@/lib/teacher-class-date-label";
import { upcomingRange } from "@/lib/student-today-items";
import { useClassLiveSessions } from "./class-student-live-pane";
import { classActiveLives, classAttendances, classUpcomingSessions, groupClassAssignments, sessionTitleInClass, classCourseTitle, type StudentClassRef } from "./class-student-model";
import type { ClassStudentTab } from "./class-student-tabs";
import { Skeleton } from "@/components/ui/skeleton";

interface Props {
  item: StudentClassRef;
  vnNow: Date;
  realNow: Date;
  onOpenTab: (tab: ClassStudentTab) => void;
}

/**
 * Ô số liệu bấm được: mở tab chi tiết. Đang tải thì hiện khung chờ (`loading`); tải lỗi thì "—". Không hiện số 0 giả.
 */
function Stat({ icon: Icon, label, value, loading, onClick }: { icon: typeof Radio; label: string; value: string; loading: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      className="h-auto min-h-[44px] flex-col items-start justify-start gap-1 whitespace-normal rounded-xl p-4 text-left text-base font-normal shadow-none hover:border-primary-300 hover:bg-card dark:hover:border-primary-700"
    >
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label}
      </span>
      {loading ? (
        <Skeleton className="h-7 w-20" aria-label="Đang tải" />
      ) : (
        <span className="text-lg font-semibold tabular-nums text-foreground">{value}</span>
      )}
    </Button>
  );
}

/** Tổng quan một lớp: khoá, giảng viên, buổi tới; ba ô số (bài cần làm, chuyên cần, live) dẫn vào tab; buổi hôm nay. */
export function ClassStudentOverviewPane({ item, vnNow, realNow, onOpenTab }: Props) {
  const range = useMemo(() => upcomingRange(vnNow), [vnNow]);
  const timetable = useMyTimetableEntries(range);
  const assignments = useMyAssignmentList();
  const attendances = useAllMyAttendances();
  const live = useClassLiveSessions(item.classId);

  const sessions = timetable.data ? classUpcomingSessions(timetable.data.entries, timetable.data.cancelled ?? [], item.classId, vnNow) : [];
  const next = sessions[0];
  const today = sessions
    .filter((s) => relativeDayLabel(s.start, vnNow) === "Hôm nay")
    .map((s) => ({ ...s, title: sessionTitleInClass(s.title, item.className) }));
  const todo = assignments.data ? groupClassAssignments(assignments.data, item.classId, realNow).todo.length : undefined;
  const summary = attendances.data ? summarizeAttendances(classAttendances(attendances.data, item)) : undefined;
  const lives = live.data ? classActiveLives(live.data.sessions, item.classId) : undefined;
  const liveNow = lives?.filter((s) => s.status === "live").length;
  const teacher = item.course?.instructor?.name?.trim();
  const courseTitle = classCourseTitle(item);

  return (
    <div className="space-y-4">
      <dl className="grid gap-3 rounded-2xl border bg-card p-4 text-sm sm:grid-cols-3">
        {courseTitle && (
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <GraduationCap className="h-4 w-4" aria-hidden="true" /> Khoá học
            </dt>
            <dd className="mt-0.5">
              {item.course ? (
                <Link href={`/courses/${item.course.slug}`} className="inline-flex min-h-[44px] items-center font-medium text-primary-600 hover:underline sm:min-h-0 dark:text-primary-400">
                  {courseTitle}
                </Link>
              ) : (
                <span className="font-medium text-foreground">{courseTitle}</span>
              )}
            </dd>
          </div>
        )}
        {teacher && (
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <User className="h-4 w-4" aria-hidden="true" /> Giảng viên
            </dt>
            <dd className="mt-0.5 truncate font-medium text-foreground">{teacher}</dd>
          </div>
        )}
        <div className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarClock className="h-4 w-4" aria-hidden="true" /> Buổi tới
          </dt>
          <dd className="mt-0.5 font-medium text-foreground">
            {timetable.isPending ? (
              <Skeleton className="h-5 w-32" aria-label="Đang tải" />
            ) : next
              ? `${relativeDayLabel(next.start, vnNow)}, ${timeRangeLabel(next.start, next.end)}`
              : timetable.data
                ? item.isEnded
                  ? "Lớp đã kết thúc"
                  : "Chưa có buổi trong 7 ngày tới"
                : "—"}
          </dd>
        </div>
      </dl>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat icon={ClipboardList} label="Bài cần làm" value={todo === undefined ? "—" : String(todo)} loading={assignments.isPending} onClick={() => onOpenTab("assignments")} />
        <Stat
          icon={UserCheck}
          label="Chuyên cần"
          value={summary === undefined ? "—" : summary.total === 0 ? "Chưa có buổi" : `${Math.round(summary.presentRate * 100)}% có mặt`}
          loading={attendances.isPending}
          onClick={() => onOpenTab("attendance")}
        />
        <Stat
          icon={Radio}
          label="Buổi live"
          value={lives === undefined ? "—" : liveNow ? `${liveNow} đang diễn ra` : `${lives.length} sắp tới`}
          loading={live.isPending}
          onClick={() => onOpenTab("live")}
        />
      </div>

      <TodaySessions items={today} now={vnNow} limit={4} />
    </div>
  );
}
