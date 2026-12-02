"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { TodaySessions, type TodaySessionItem } from "@/components/common/today-sessions";
import { SessionCheckIn } from "@/components/attendance/session-check-in";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useLiveSessions } from "@/hooks/queries/use-live-sessions";
import { useMyAttendances } from "@/hooks/queries/use-sessions";
import { fetchMyAssignments } from "@/lib/fetch-my-assignments";
import { liveRecordingsHref } from "@/lib/live-recordings-link";
import { checkInWindow } from "@/lib/student-check-in-window";
import {
  buildStudentTodayItems,
  todayAssignmentItems,
  todayClassItems,
  todayLiveItems,
  upcomingRange,
  type StudentTodayItem,
} from "@/lib/student-today-items";
import { toVnWallClock } from "@/lib/teacher-schedule-events";
import { cn } from "@/lib/utils";

/** Cùng khoá cache với trang /my-assignments (một request `/me/assignments` cho cả hai nơi). */
export const MY_ASSIGNMENTS_QUERY_KEY = ["my-assignments-aggregated"] as const;

export function useMyAssignmentList() {
  return useQuery({ queryKey: MY_ASSIGNMENTS_QUERY_KEY, queryFn: fetchMyAssignments });
}

/** Cùng tham số với trang Lịch học để hai nơi dùng chung cache danh sách buổi live. */
export const STUDENT_LIVE_PARAMS = { page_size: 100 } as const;

const smallButton = (variant: "default" | "outline") => cn(buttonVariants({ variant, size: "sm" }), "min-h-9");

/**
 * Khối "Hôm nay" của học viên (trang chủ và trang Lịch học): buổi lớp có nút Check-in trong cửa sổ quanh giờ học,
 * buổi live có "Vào lớp live" khi đang diễn ra, bài tập hạn hôm nay hoặc quá hạn còn nộp muộn có "Làm bài".
 * `showEmpty`: trang chủ hiện thẻ "Hôm nay bạn không có…" khi trống; trang Lịch học thì ẩn hẳn.
 */
export function StudentTodayWidget({ showEmpty = false }: { showEmpty?: boolean }) {
  const [vnNow] = useState(() => toVnWallClock(new Date()));
  const [realNow] = useState(() => new Date());
  // Cùng khoảng với widget "Buổi sắp tới" của trang chủ: một request thời khoá biểu cho cả hai.
  const range = useMemo(() => upcomingRange(vnNow), [vnNow]);

  const timetable = useMyTimetableEntries(range);
  const live = useLiveSessions(STUDENT_LIVE_PARAMS);
  const assignments = useMyAssignmentList();
  const attendances = useMyAttendances({ page: 1, page_size: 50 });

  const items = useMemo(
    () =>
      buildStudentTodayItems({
        classes: todayClassItems(timetable.data?.entries ?? [], timetable.data?.cancelled ?? [], vnNow),
        lives: todayLiveItems(live.data?.sessions ?? [], vnNow),
        assignments: todayAssignmentItems(assignments.data ?? [], realNow, vnNow),
      }),
    [timetable.data, live.data, assignments.data, vnNow, realNow],
  );

  const attendanceBySession = useMemo(
    () => new Map((attendances.data?.attendances ?? []).map((a) => [a.session_id, a])),
    [attendances.data],
  );

  // Lần tải đầu của thời khoá biểu: chưa được kết luận "hôm nay không có buổi".
  if (timetable.isPending) {
    return showEmpty ? <Skeleton className="h-36 w-full rounded-xl" /> : null;
  }

  // Thời khoá biểu lỗi lần đầu: không kết luận "hôm nay trống"; trang chủ báo lỗi kèm "Thử lại", trang Lịch học đã có
  // thông báo lỗi riêng nên ẩn.
  if (timetable.isError && !timetable.data) {
    if (!showEmpty) return null;
    return (
      <Card className="p-4 text-sm text-muted-foreground md:p-5">
        Chưa tải được lịch hôm nay.{" "}
        <button type="button" onClick={() => timetable.refetch()} className="font-medium text-primary-600 underline dark:text-primary-400">
          Thử lại
        </button>
      </Card>
    );
  }

  const rows: TodaySessionItem[] = items.map((item) => toRow(item, vnNow, attendanceBySession, live.data?.sessions ?? []));

  if (rows.length === 0) {
    if (!showEmpty) return null;
    return (
      <Card className="flex items-center gap-3 p-4 md:p-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-950 dark:text-primary-400">
          <CalendarCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">Hôm nay bạn không có buổi học hay bài đến hạn.</p>
          <Link href="/schedule" className="text-sm font-medium text-primary-600 hover:underline dark:text-primary-400">
            Xem lịch học
          </Link>
        </div>
      </Card>
    );
  }

  const sourcesStale = [live, assignments].some((q) => q.isError && q.data !== undefined) || (timetable.isError && !!timetable.data);
  return (
    <div className="space-y-2">
      {sourcesStale && (
        <StaleDataNotice
          resourceLabel="khối hôm nay"
          onRetry={() => {
            if (timetable.isError) void timetable.refetch();
            if (live.isError) void live.refetch();
            if (assignments.isError) void assignments.refetch();
          }}
        />
      )}
      <TodaySessions
      items={rows}
      now={vnNow}
      limit={4}
      unit="mục"
      footerLink={showEmpty ? { href: "/schedule", label: "Xem lịch học" } : undefined}
      />
    </div>
  );
}

type Attendance = { session_id: string; check_in_time?: string; check_out_time?: string };

function toRow(
  item: StudentTodayItem,
  now: Date,
  attendanceBySession: Map<string, Attendance>,
  liveSessions: { id: string; status: string }[],
): TodaySessionItem {
  if (item.kind === "assignment") {
    return {
      id: item.id,
      start: item.start,
      end: item.end,
      timeLabel: item.overdue ? "Quá hạn" : `Hạn ${format(item.start, "HH:mm")}`,
      title: `Bài tập: ${item.title}`,
      detail: item.overdue ? "Còn nộp muộn được" : undefined,
      action: (
        <Link href="/my-assignments" className={smallButton("default")}>
          Làm bài
        </Link>
      ),
    };
  }
  if (item.kind === "live") {
    const liveId = item.id.replace(/^live-/, "");
    const recordings = liveRecordingsHref(liveSessions.find((s) => s.id === liveId) ?? { id: liveId, status: item.liveStatus });
    return {
      id: item.id,
      start: item.start,
      end: item.end,
      title: `Live: ${item.title}`,
      detail: item.detail,
      action:
        item.liveStatus === "live" ? (
          <Link href={`/rooms/${encodeURIComponent(liveId)}`} className={smallButton("default")}>
            Vào lớp live
          </Link>
        ) : recordings ? (
          <Link href={recordings} className={smallButton("outline")}>
            Xem bản ghi
          </Link>
        ) : undefined,
    };
  }
  const att = item.sessionId ? attendanceBySession.get(item.sessionId) : undefined;
  const state = item.sessionId
    ? checkInWindow(
        { start: item.start, end: item.end, sessionStatus: item.sessionStatus, checkedInAt: att?.check_in_time, checkedOutAt: att?.check_out_time },
        now,
      )
    : null;
  return {
    id: item.id,
    start: item.start,
    end: item.end,
    title: item.title,
    detail: item.detail,
    action:
      state && item.sessionId && (state.kind === "open" || state.kind === "checked-in") ? (
        <SessionCheckIn sessionId={item.sessionId} checkedInAt={att?.check_in_time} />
      ) : state?.kind === "not-yet" ? (
        <span className="text-xs text-muted-foreground">Check-in từ {format(state.opensAt, "HH:mm")}</span>
      ) : state?.kind === "done" ? (
        <span className="text-xs text-muted-foreground">Đã điểm danh</span>
      ) : undefined,
  };
}
