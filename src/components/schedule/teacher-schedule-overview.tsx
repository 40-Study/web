import Link from "next/link";
import { CalendarX, ClipboardCheck, FileClock, PlayCircle, Video } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { TeacherTodaySessions, type TodaySessionItem } from "@/components/classes/teacher-today-sessions";
import type { ScheduleEvent, ScheduleStat } from "@/components/schedule/week-calendar-grid";
import type { TeacherScheduleToday } from "@/hooks/queries/use-teacher-schedule-today";
import { relativeDayLabel } from "@/lib/teacher-class-date-label";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface TeacherScheduleOverviewProps {
  today: TeacherScheduleToday;
  stats: ScheduleStat[];
  /** Số đơn xin vắng chờ duyệt; vắng (chưa tải / lỗi) thì ẩn thẻ. */
  pendingAbsences?: number;
  /** Mở buổi live sắp diễn ra ở hộp sửa (có nút "Bắt đầu và vào phòng"). */
  onOpenLive: (event: ScheduleEvent) => void;
}

const ACTION = cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-[44px] gap-1 sm:min-h-0");

function liveAction(event: ScheduleEvent, onOpenLive: (e: ScheduleEvent) => void) {
  if (event.status === "ongoing") {
    return (
      <Link href={`/rooms/${event.id}`} prefetch={false} className={cn(buttonVariants({ size: "sm" }), "min-h-[44px] gap-1 sm:min-h-0")}>
        <Video className="h-4 w-4" aria-hidden="true" /> Vào phòng live
      </Link>
    );
  }
  if (event.status === "upcoming") {
    return (
      <Button type="button" variant="outline" size="sm" className="min-h-[44px] gap-1 sm:min-h-0" onClick={() => onOpenLive(event)}>
        <PlayCircle className="h-4 w-4" aria-hidden="true" /> Mở buổi live
      </Button>
    );
  }
  return event.recordingsUrl ? <Link href={event.recordingsUrl} className={ACTION}>Xem bản ghi</Link> : null;
}

/**
 * Màn đầu của lịch giảng dạy: khối "Hôm nay" (buổi lớp có nút Điểm danh, buổi live có nút vào/mở phòng; tối đa 4
 * dòng + "+N") bên trái, cột thẻ số bên phải (giờ dạy, số buổi trong khoảng đang xem, đơn xin vắng chờ duyệt).
 */
export function TeacherScheduleOverview({ today, stats, pendingAbsences, onOpenLive }: TeacherScheduleOverviewProps) {
  const items: TodaySessionItem[] = [
    ...today.classToday.map((o) => ({
      id: o.id,
      start: o.start,
      end: o.end,
      title: o.className || "Buổi học của lớp",
      detail: o.room,
      action: (
        <Link href={`/teacher/classes/${o.classId}/attendance`} className={ACTION}>
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Điểm danh
        </Link>
      ),
    })),
    ...today.liveToday.map((e) => ({
      id: e.id,
      start: new Date(e.startTime),
      end: new Date(e.endTime),
      title: e.title,
      detail: e.location ? `Live · ${e.location}` : "Live",
      action: liveAction(e, onOpenLive),
    })),
  ].sort((a, b) => a.start.getTime() - b.start.getTime());

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2">
        {items.length > 0 ? (
          <TeacherTodaySessions items={items} now={today.now} limit={4} />
        ) : (
          <section className="flex h-full items-start gap-3 rounded-xl border bg-card p-4 shadow-xs">
            <CalendarX className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="text-sm">
              <p className="font-medium text-foreground">Hôm nay bạn không có buổi dạy nào.</p>
              {today.next && (
                <p className="mt-1 text-muted-foreground">
                  Buổi tới: {relativeDayLabel(today.next.start, today.now)} {format(today.next.start, "HH:mm")} · {today.next.title}
                </p>
              )}
            </div>
          </section>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
        {stats.map((s) => (
          <div key={s.key} data-testid="schedule-stat" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs">
            {s.icon && <div className="rounded-lg bg-muted/50 p-2">{s.icon}</div>}
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-lg font-semibold text-foreground">{s.value}</p>
            </div>
          </div>
        ))}
        {pendingAbsences !== undefined && (
          <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs">
            <div className="rounded-lg bg-muted/50 p-2"><FileClock className="h-5 w-5 text-amber-500" aria-hidden="true" /></div>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">Đơn xin vắng chờ duyệt</p>
              <p className="text-lg font-semibold text-foreground">{pendingAbsences}</p>
            </div>
            <Link href="/teacher/absence-requests" className="text-sm font-medium text-primary-600 hover:underline dark:text-primary-400">
              Xem đơn
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
