import Link from "next/link";
import { CalendarX, ClipboardCheck, FileClock, PlayCircle, Video } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TeacherTodaySessions, type TodaySessionItem } from "@/components/classes/teacher-today-sessions";
import type { ScheduleEvent, ScheduleStat } from "@/components/schedule/week-calendar-grid";
import type { TeacherScheduleToday } from "@/hooks/queries/use-teacher-schedule-today";
import { canJoinClassRoom, ROOM_JOIN_AFTER_MS, ROOM_JOIN_BEFORE_MS, roomHref } from "@/lib/class-session-room";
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
  /** Neo của lịch bên dưới (vd. "#lich-giang-day"): "+ N buổi nữa" cuộn tới đó. */
  calendarAnchor?: string;
  /** Nút bên phải mỗi buổi lớp. Mặc định "Điểm danh" (trang của giảng viên); khu /org trỏ tới trang quản lý lớp. */
  classLink?: { href: (classId: string) => string; label: string };
  /** Câu khi hôm nay không có buổi. Mặc định nói với giảng viên ("Hôm nay bạn không có buổi dạy nào."). */
  emptyTodayText?: string;
}

const ACTION = cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-[44px] gap-1 sm:min-h-0");

/**
 * Nút của buổi live lẻ ở "Hôm nay". Phòng đóng cứng ở giờ kết thúc + 15 phút (backend chốt "đã kết thúc"): từ mốc đó không
 * còn "Mở buổi live"/"Vào phòng live" kể cả khi danh sách chưa tải lại; từ giờ kết thúc tới lúc đóng thì báo số phút còn lại.
 */
function liveAction(event: ScheduleEvent, onOpenLive: (e: ScheduleEvent) => void, now: Date) {
  const end = new Date(event.fullEndTime ?? event.endTime).getTime();
  const closeAt = end + ROOM_JOIN_AFTER_MS;
  const open = event.status === "ongoing" || event.status === "upcoming";
  if (open && now.getTime() >= closeAt) {
    return <span className="text-sm text-muted-foreground">Phòng đã đóng</span>;
  }
  if (event.status === "ongoing") {
    const minutesLeft = Math.max(1, Math.ceil((closeAt - now.getTime()) / 60_000));
    return (
      <Link href={`/rooms/${event.id}`} prefetch={false} className={cn(buttonVariants({ size: "sm" }), "min-h-[44px] gap-1 sm:min-h-0")}>
        <Video className="h-4 w-4" aria-hidden="true" /> Vào phòng live
        {now.getTime() >= end && <span className="font-normal"> · còn {minutesLeft} phút</span>}
      </Link>
    );
  }
  if (event.status === "upcoming") {
    // Backend chỉ cho bắt đầu từ 15 phút trước giờ hẹn: trước đó báo giờ mở thay vì nút bấm sẽ bị từ chối.
    const openAt = new Date(event.startTime).getTime() - ROOM_JOIN_BEFORE_MS;
    if (now.getTime() < openAt) {
      return <span className="text-sm text-muted-foreground">Mở từ {format(openAt, "HH:mm")}</span>;
    }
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
export function TeacherScheduleOverview({ today, stats, pendingAbsences, onOpenLive, calendarAnchor, classLink, emptyTodayText }: TeacherScheduleOverviewProps) {
  const link = classLink ?? { href: (classId: string) => `/teacher/classes/${classId}/attendance`, label: "Điểm danh" };
  const items: TodaySessionItem[] = [
    ...today.classToday.map((o) => ({
      id: o.id,
      start: o.start,
      end: o.end,
      // Cùng câu dự phòng với lịch bên dưới khi backend thiếu tên lớp.
      title: o.className || "Lịch học của lớp",
      detail: [o.room, o.notes].filter(Boolean).join(" · ") || undefined,
      action: (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* Phòng live do backend tự tạo từ T-15: vào được từ 15 phút trước giờ học tới 15 phút sau giờ kết thúc. */}
          {o.liveRoom && canJoinClassRoom(o.liveRoom, o.start, o.end, today.now) && (
            <Link href={roomHref(o.liveRoom)} prefetch={false} className={cn(buttonVariants({ size: "sm" }), "min-h-[44px] gap-1 sm:min-h-0")}>
              <Video className="h-4 w-4" aria-hidden="true" /> Vào phòng
            </Link>
          )}
          <Link href={link.href(o.classId)} className={ACTION}>
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> {link.label}
          </Link>
        </div>
      ),
    })),
    ...today.liveToday.map((e) => ({
      id: e.id,
      start: new Date(e.startTime),
      end: new Date(e.endTime),
      title: e.title,
      detail: e.location ? `Live · ${e.location}` : "Live",
      action: liveAction(e, onOpenLive, today.now),
    })),
  ].sort((a, b) => a.start.getTime() - b.start.getTime());

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2">
        {today.isLoading && items.length === 0 ? (
          <Skeleton className="h-40 w-full rounded-xl" aria-busy="true" aria-label="Đang tải buổi dạy hôm nay" />
        ) : today.isError ? (
          <section role="alert" className="flex h-full flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 shadow-card">
            <CalendarX className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="flex-1 text-sm text-foreground">Không tải được lịch hôm nay.</p>
            <Button type="button" variant="outline" size="sm" onClick={today.refetch}>Thử lại</Button>
          </section>
        ) : items.length > 0 ? (
          <TeacherTodaySessions items={items} now={today.now} limit={4} moreHref={calendarAnchor} />
        ) : (
          <section className="flex h-full items-start gap-3 rounded-2xl border bg-card p-4 shadow-card">
            <CalendarX className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="text-sm">
              <p className="font-medium text-foreground">{emptyTodayText ?? "Hôm nay bạn không có buổi dạy nào."}</p>
              {today.next && (
                <p className="mt-1 text-muted-foreground">
                  Buổi tới: {relativeDayLabel(today.next.start, today.now)} {format(today.next.start, "HH:mm")} · {today.next.title}
                </p>
              )}
            </div>
          </section>
        )}
      </div>
      {/* Dưới lg: 3 chip số nhỏ trên một hàng (nhãn ngắn, không icon) để lịch còn trong màn hình đầu; lg: cột thẻ bên phải. */}
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-1 lg:gap-3">
        {stats.map((s) => (
          <div key={s.key} data-testid="schedule-stat" className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2 shadow-xs lg:px-4 lg:py-3">
            {s.icon && <div className="hidden rounded-lg bg-muted/50 p-2 lg:block">{s.icon}</div>}
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                <span className="lg:hidden">{s.shortLabel ?? s.label}</span>
                <span className="hidden lg:inline">{s.label}</span>
              </p>
              <p className="text-base font-semibold text-foreground lg:text-lg">{s.value}</p>
            </div>
          </div>
        ))}
        {pendingAbsences !== undefined && (
          <div className="relative flex items-center gap-3 rounded-xl border bg-card px-3 py-2 shadow-xs lg:px-4 lg:py-3">
            <div className="hidden rounded-lg bg-muted/50 p-2 lg:block"><FileClock className="h-5 w-5 text-amber-500" aria-hidden="true" /></div>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">
                <span className="lg:hidden">Đơn vắng chờ</span>
                <span className="hidden lg:inline">Đơn xin vắng chờ duyệt</span>
              </p>
              <p className="text-base font-semibold text-foreground lg:text-lg">{pendingAbsences}</p>
            </div>
            {/* Mobile: cả chip là link (chữ "Xem đơn" chỉ cho trình đọc màn hình); lg: link chữ cao ≥ 32px bên phải. */}
            <Link
              href="/teacher/absence-requests"
              className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:static lg:inline-flex lg:min-h-8 lg:items-center lg:text-sm lg:font-medium lg:text-primary-600 lg:hover:underline lg:dark:text-primary-400"
            >
              <span className="sr-only lg:not-sr-only">Xem đơn</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
