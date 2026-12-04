"use client";
import { useState, useMemo, useCallback } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/components/common/retry-button";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useLiveSessions } from "@/hooks/queries/use-live-sessions";
import WeekCalendarGrid, { type ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import { PersonalEventDialog } from "@/components/schedule/personal-event-dialog";
import { usePersonalScheduleEvents } from "@/hooks/queries/use-personal-schedule-events";
import { isPersonalScheduleEvent, nextPersonalEventSlot } from "@/lib/personal-event-schedule";
import type { PersonalEvent } from "@/services/personal-event.service";
import ScheduleEventDetailDialog from "@/components/schedule/schedule-event-detail-dialog";
import { classRoomIds } from "@/lib/class-session-room";
import { liveSessionToEvent, timetableEntriesToEvents, visibleDateRange, toVnWallClock } from "@/lib/teacher-schedule-events";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { liveRecordingsHref } from "@/lib/live-recordings-link";
import { staleQueries } from "@/components/common/stale-queries";
import { PageHeader } from "@/components/common/page-header";
import { StudentTodayWidget, type StudentTodaySource } from "@/components/dashboard/student-today-widget";
import { STUDENT_LIVE_PARAMS } from "@/lib/student-today-items";

// ─── Page ───────────────────────────────────────────────────────────────────


/**
 * Nguồn mà khối "Hôm nay" tự báo lỗi ở trang này. Buổi live do trang báo (cùng `STUDENT_LIVE_PARAMS`, cùng khoá cache);
 * thời khoá biểu của khối là khoảng hôm nay..+7, khác khoá với tuần đang xem nên khối tự báo.
 */
const TODAY_WIDGET_OWN_SOURCES: readonly StudentTodaySource[] = ["timetable", "assignments", "attendances"];

export default function SchedulePage() {
  const today = useMemo(() => toVnWallClock(new Date()), []);
  const [range, setRange] = useState<{ from: string; to: string }>();
  const [detail, setDetail] = useState<ScheduleEvent | null>(null);
  // Việc riêng lưu ở backend (`/me/events`); `editing` null = thêm mới.
  const [personalDialog, setPersonalDialog] = useState<{ open: boolean; date: Date; hour: number; editing: PersonalEvent | null }>({ open: false, date: today, hour: 9, editing: null });
  const { events: personalEvents, find: findPersonal, isError: personalError, data: personalData, refetch: refetchPersonal } = usePersonalScheduleEvents(range);
  const { data: timetable, isLoading, isError, refetch: refetchTimetable } = useMyTimetableEntries(range);
  const { data: sessions, isError: liveError, refetch: refetchLive } = useLiveSessions(STUDENT_LIVE_PARAMS);
  // Q9-STU-02: chỉ báo lỗi khi nguồn lỗi chưa có dữ liệu cache; "Thử lại" gọi lại đúng nguồn đang lỗi.
  const timetableFailed = isError && timetable === undefined;
  const liveFailed = liveError && sessions === undefined;
  const personalFailed = personalError && personalData === undefined;
  // Q10 #148 H1: refetch nền lỗi mà còn dữ liệu cache thì giữ lịch đang xem + MỘT thông báo "Thử lại" cho cả hai nguồn.
  const stale = staleQueries([
    { isError, data: timetable, refetch: refetchTimetable },
    { isError: liveError, data: sessions, refetch: refetchLive },
    { isError: personalError, data: personalData, refetch: refetchPersonal },
  ]);
  const retryLoad = () => Promise.all([timetableFailed && refetchTimetable(), liveFailed && refetchLive(), personalFailed && refetchPersonal()]);
  const handleRange = useCallback((start: Date, end: Date) => {
    const next = visibleDateRange(start, end);
    setRange(current => current?.from === next.from && current?.to === next.to ? current : next);
  }, []);
  const events = useMemo(() => {
    const classEvents = timetableEntriesToEvents(timetable?.entries ?? [], { range, cancelled: timetable?.cancelled, audience: "student" }).map(event => ({ ...event, teacher: undefined }));
    // Phòng đã gắn vào một buổi lớp thì buổi lớp đã có nút "Vào phòng": không vẽ thêm khối live trùng.
    const attachedRooms = classRoomIds(timetable?.entries ?? []);
    const liveEvents = (sessions?.sessions ?? []).filter(session => !attachedRooms.has(session.id)).map(session => ({ ...liveSessionToEvent(session), teacher: undefined, room: { sessionId: session.id, status: session.status }, recordingsUrl: liveRecordingsHref(session) }));
    return [...classEvents, ...liveEvents, ...personalEvents];
  }, [timetable, range, sessions, personalEvents]);
  // Lề trang như các trang học viên khác (trước đây lịch dính sát mép sidebar/màn hình).
  return <div className="mx-auto w-full max-w-[1600px] space-y-4 px-3 py-4 sm:px-4 lg:px-6">
    <PageHeader title="Lịch học" description="Buổi học của lớp, buổi live và ghi chú cá nhân của bạn." />
    {/* Khối "Hôm nay" (check-in, vào live, bài đến hạn) không phụ thuộc tuần đang xem; trống thì ẩn. */}
    <StudentTodayWidget reportSources={TODAY_WIDGET_OWN_SOURCES} collapsibleOnMobile />
    {isLoading && <p role="status" className="mb-2 text-xs text-muted-foreground">Đang tải lịch học…</p>}
    {(timetableFailed || liveFailed || personalFailed) && <p role="alert" className="mb-2 flex flex-wrap items-center gap-2 text-sm text-red-600">Chưa tải được đầy đủ lịch học. <RetryButton asLink onRetry={retryLoad} className="min-h-[44px] font-medium underline disabled:opacity-60 sm:min-h-0" /></p>}
    {stale.isStale && <StaleDataNotice resourceLabel="lịch học" onRetry={stale.retry} />}
    {/* QA-A-15: học viên chỉ tạo được ghi chú cá nhân, không tạo buổi học như giáo viên. */}
    {/* Như lịch giảng dạy: buổi trùng giờ gộp "+N", mobile mở sẵn dạng danh sách theo ngày. */}
    <WeekCalendarGrid events={events} loading={isLoading} heading="Thời khoá biểu" headingLevel="h2" eventMaxStack={2} agendaView selectable selectionHelp="Bấm hoặc kéo trên lịch để thêm ghi chú cá nhân." onRangeChange={handleRange}
      onSelectMore={start => setPersonalDialog({ open: true, date: start, hour: start.getHours(), editing: null })}
      onEventClick={event => { if (isPersonalScheduleEvent(event)) setPersonalDialog({ open: true, date: today, hour: 9, editing: findPersonal(event) ?? null }); else setDetail(event); }}
      headerActions={<Button size="sm" variant="outline" className="rounded-lg gap-1.5" onClick={() => setPersonalDialog({ open: true, ...nextPersonalEventSlot(toVnWallClock(new Date())), editing: null })}><Plus className="h-4 w-4" />Ghi chú</Button>}
    />
    <PersonalEventDialog open={personalDialog.open} onOpenChange={open => setPersonalDialog(current => ({ ...current, open }))} event={personalDialog.editing} defaultDate={personalDialog.date} defaultHour={personalDialog.hour} />
    <ScheduleEventDetailDialog event={detail} open={!!detail} onOpenChange={open => { if (!open) setDetail(null); }} />
  </div>;
}
