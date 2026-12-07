"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { CalendarCheck, ChevronDown } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { RetryButton } from "@/components/common/retry-button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { staleQueries, type StaleCheckableQuery } from "@/components/common/stale-queries";
import { TodaySessions, type TodaySessionItem } from "@/components/common/today-sessions";
import { SessionCheckInByWindow } from "@/components/attendance/session-check-in-by-window";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useLiveSessions } from "@/hooks/queries/use-live-sessions";
import { useMyAssignmentList } from "@/hooks/queries/use-my-assignment-list";
import { useMyAttendances } from "@/hooks/queries/use-sessions";
import { useVnNow } from "@/hooks/use-vn-now";
import { classRoomIds, roomHref } from "@/lib/class-session-room";
import { classRoomEntry, liveRoomEntry } from "@/lib/live-session-countdown";
import { LiveRoomEntryAction } from "@/components/livestream/live-room-entry-action";
import { liveRecordingsHref } from "@/lib/live-recordings-link";
import {
  STUDENT_LIVE_PARAMS,
  buildStudentTodayItems,
  todayAssignmentItems,
  todayClassItems,
  todayLiveItems,
  upcomingRange,
  type StudentTodayItem,
} from "@/lib/student-today-items";
import { cn } from "@/lib/utils";

/** Nguồn dữ liệu của khối "Hôm nay". */
export type StudentTodaySource = "timetable" | "live" | "assignments" | "attendances";

/** Mobile: nút hành động cao 44px (vùng chạm); từ sm về cỡ nút nhỏ như khu giảng viên. */
const TAP = "min-h-[44px] sm:min-h-0";
const smallButton = (variant: "default" | "outline") => cn(buttonVariants({ variant, size: "sm" }), TAP);
/** Ô chứa nút "Vào phòng" và dòng trạng thái (Phòng mở lúc… / Chờ giáo viên bắt đầu). */
const ENTRY_CELL = "flex flex-col items-end gap-1";

interface StudentTodayWidgetProps {
  /** Trang chủ hiện thẻ "Hôm nay bạn không có…" khi trống; trang Lịch học thì ẩn hẳn (trừ thông báo lỗi). */
  showEmpty?: boolean;
  /**
   * Nguồn mà KHỐI NÀY tự báo lỗi (thông báo "Thử lại"). Nguồn còn lại do trang chứa báo, vì trang đã tải đúng query đó
   * (cùng khoá cache) và đã có thông báo của mình: mỗi query lỗi chỉ được có MỘT nút "Thử lại" trên trang (Q10 #148 M3).
   */
  reportSources?: readonly StudentTodaySource[];
  /**
   * Dưới sm thu khối thành một dòng tóm tắt bấm để mở (trang Lịch học: khối đầy đủ đẩy lịch xuống dưới màn hình đầu,
   * còn danh sách lịch đã có phần hôm nay). Từ sm luôn mở.
   */
  collapsibleOnMobile?: boolean;
}

/** "2 buổi · 1 bài": tóm tắt khối khi thu gọn. Buổi live tính là buổi. */
export function todaySummary(items: { kind: string }[]): string {
  const sessions = items.filter((i) => i.kind !== "assignment").length;
  const assignments = items.length - sessions;
  return [sessions && `${sessions} buổi`, assignments && `${assignments} bài đến hạn`].filter(Boolean).join(" · ");
}

/**
 * Khối "Hôm nay" của học viên (trang chủ, trang Lịch học): buổi lớp có Check-in trong cửa sổ quanh giờ học, buổi live
 * và buổi lớp có lối vào phòng theo quy tắc chung (`liveRoomEntry`: "Vào phòng" từ T-15, trước đó "Phòng mở lúc HH:mm"), bài tập hạn hôm nay hoặc quá hạn còn nộp muộn có "Làm bài". "Bây giờ" tính lại
 * mỗi phút và khi tab hiện lại (`useVnNow`).
 */
export function StudentTodayWidget({ showEmpty = false, reportSources = [], collapsibleOnMobile = false }: StudentTodayWidgetProps) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const { vnNow, realNow } = useVnNow();
  // Khoảng là chuỗi ngày nên khoá cache chỉ đổi khi sang ngày mới. Cùng khoảng với "Buổi sắp tới" ở trang chủ.
  const range = useMemo(() => upcomingRange(vnNow), [vnNow]);

  const timetable = useMyTimetableEntries(range);
  const live = useLiveSessions(STUDENT_LIVE_PARAMS);
  const assignments = useMyAssignmentList();
  const attendances = useMyAttendances({ page: 1, page_size: 50 });

  const items = useMemo(
    () =>
      buildStudentTodayItems({
        classes: todayClassItems(timetable.data?.entries ?? [], timetable.data?.cancelled ?? [], vnNow),
        lives: todayLiveItems(live.data?.sessions ?? [], vnNow, classRoomIds(timetable.data?.entries ?? [])),
        assignments: todayAssignmentItems(assignments.data ?? [], realNow, vnNow),
      }),
    [timetable.data, live.data, assignments.data, vnNow, realNow],
  );

  const attendanceBySession = useMemo(
    () => new Map((attendances.data?.attendances ?? []).map((a) => [a.session_id, a])),
    [attendances.data],
  );

  const sources: Record<StudentTodaySource, StaleCheckableQuery> = {
    timetable: { isError: timetable.isError, data: timetable.data, refetch: timetable.refetch },
    live: { isError: live.isError, data: live.data, refetch: live.refetch },
    assignments: { isError: assignments.isError, data: assignments.data, refetch: assignments.refetch },
    attendances: { isError: attendances.isError, data: attendances.data, refetch: attendances.refetch },
  };
  const reported = reportSources.map((key) => sources[key]);
  const stale = staleQueries(reported);
  const firstLoadFailed = reported.filter((q) => q.isError && q.data === undefined);
  const retryFailed = () => Promise.all(firstLoadFailed.map((q) => q.refetch()));

  // Lần tải đầu của thời khoá biểu: chưa được kết luận "hôm nay không có buổi".
  if (timetable.isPending) {
    return showEmpty ? <Skeleton className="h-36 w-full rounded-xl" /> : null;
  }

  const notices = (
    <>
      {stale.isStale && <StaleDataNotice resourceLabel="khối hôm nay" onRetry={stale.retry} />}
      {firstLoadFailed.length > 0 && (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          Chưa tải được đầy đủ dữ liệu hôm nay.
          <RetryButton asLink onRetry={retryFailed} className={cn("font-medium underline", TAP)} />
        </p>
      )}
    </>
  );
  const hasNotice = stale.isStale || firstLoadFailed.length > 0;

  // Thời khoá biểu lỗi lần đầu: không kết luận "hôm nay trống". Nút "Thử lại" chỉ có khi khối này báo nguồn đó
  // (nằm trong `notices`); nếu không, trang chứa đã có nút cho chính query này.
  if (timetable.isError && !timetable.data) {
    if (!showEmpty) return hasNotice ? <div className="space-y-2">{notices}</div> : null;
    return (
      <div className="space-y-2">
        {notices}
        <Card className="p-4 text-sm text-muted-foreground md:p-5">Chưa tải được lịch hôm nay.</Card>
      </div>
    );
  }

  const rows: TodaySessionItem[] = items.map((item) => toRow(item, vnNow, attendanceBySession, live.data?.sessions ?? []));

  if (rows.length === 0) {
    if (!showEmpty) return hasNotice ? <div className="space-y-2">{notices}</div> : null;
    return (
      <div className="space-y-2">
        {notices}
        <Card className="flex items-center gap-3 p-4 md:p-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-950 dark:text-primary-400">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">Hôm nay bạn không có buổi học hay bài đến hạn.</p>
            <Link href="/schedule" className={cn("inline-flex items-center text-sm font-medium text-primary-600 hover:underline dark:text-primary-400", TAP)}>
              Xem lịch học
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {notices}
      {collapsibleOnMobile && (
        <Button
          type="button"
          variant="outline"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded((v) => !v)}
          className="h-auto min-h-[44px] w-full justify-start gap-2 rounded-xl px-4 py-2 text-left text-sm font-normal sm:hidden"
        >
          <CalendarCheck className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden="true" />
          <span className="font-semibold text-foreground">Hôm nay</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{todaySummary(items)}</span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} aria-hidden="true" />
        </Button>
      )}
      <div id={panelId} className={collapsibleOnMobile && !expanded ? "hidden sm:block" : undefined}>
      <TodaySessions
        items={rows}
        now={vnNow}
        // Trang chủ rút gọn 4 dòng và "+ N mục nữa" dẫn tới danh sách đầy đủ ở trang Lịch học; chính trang đó hiện đủ.
        limit={showEmpty ? 4 : rows.length}
        moreHref={showEmpty ? "/schedule" : undefined}
        unit="mục"
        footerLink={showEmpty ? { href: "/schedule", label: "Xem lịch học" } : undefined}
      />
      </div>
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
      // Trang Bài tập chưa có link tới đúng một bài; dẫn tới danh sách.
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
    const entry = liveRoomEntry({ status: item.liveStatus, start: item.start, end: item.end }, now);
    return {
      id: item.id,
      start: item.start,
      end: item.end,
      title: `Live: ${item.title}`,
      detail: item.detail,
      // Lối vào phòng theo quy tắc chung (`liveRoomEntry`): live, hoặc scheduled từ T-15; trước đó "Phòng mở lúc HH:mm".
      action:
        entry.kind !== "none" ? (
          <div className={ENTRY_CELL}>
            <LiveRoomEntryAction entry={entry} href={`/rooms/${encodeURIComponent(liveId)}`} now={now} buttonClassName={smallButton("default")} />
          </div>
        ) : recordings ? (
          <Link href={recordings} className={smallButton("outline")}>
            Xem bản ghi
          </Link>
        ) : undefined,
    };
  }
  const att = item.sessionId ? attendanceBySession.get(item.sessionId) : undefined;
  return {
    id: item.id,
    start: item.start,
    end: item.end,
    title: item.title,
    detail: item.detail,
    // Cùng cửa sổ check-in và cùng câu chữ với trang Chuyên cần. Nút của SessionCheckIn nằm trong div bọc: kéo vùng chạm
    // 44px xuống các nút con. Lối vào phòng: xem `classRoomEntry`.
    action: item.sessionId ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        {/* Chưa có phòng thì không bao giờ là "join" (backend gắn phòng ở T-15), chỉ có thể là "Phòng mở lúc HH:mm". */}
        <LiveRoomEntryAction
          entry={classRoomEntry(item.room, item.start, item.end, now)}
          href={item.room ? roomHref(item.room) : ""}
          now={now}
          buttonClassName={smallButton("default")}
        />
        <SessionCheckInByWindow
          sessionId={item.sessionId}
          start={item.start}
          end={item.end}
          sessionStatus={item.sessionStatus}
          checkedInAt={att?.check_in_time}
          checkedOutAt={att?.check_out_time}
          now={now}
          className="[&_button]:min-h-[44px] sm:[&_button]:min-h-0"
        />
      </div>
    ) : undefined,
  };
}
