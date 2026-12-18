"use client";

import { useCallback, useMemo, useState } from "react";
import { format } from "date-fns";
import { CalendarCheck, CalendarPlus, Clock, Plus } from "lucide-react";
import { LiveSessionLaunch } from "@/components/teacher/live-session-launch";
import { StartClassNowButton } from "@/components/teacher/start-class-now-button";
import { TeacherPageHeader } from "@/components/teacher/teacher-page-header";
import { TeacherScheduleOverview } from "@/components/schedule/teacher-schedule-overview";
import { formatToday, getGreeting } from "@/components/dashboard/greeting";
import { useTeacherAbsenceRequests } from "@/hooks/queries/use-absence-requests";
import { useTeacherScheduleToday } from "@/hooks/queries/use-teacher-schedule-today";
import { TeacherScheduleSourceFilter } from "@/components/teacher/teacher-schedule-source-filter";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import WeekCalendarGrid from "@/components/schedule/week-calendar-grid";
import ScheduleEventDetailDialog from "@/components/schedule/schedule-event-detail-dialog";
import ScheduleEventTooltip from "@/components/schedule/schedule-event-tooltip";
import ScheduleEventFormDialog from "@/components/schedule/schedule-event-form-dialog";
import type { ScheduleEvent, ScheduleStat } from "@/components/schedule/week-calendar-grid";
import type { EventFormData } from "@/components/schedule/schedule-event-form-dialog";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { staleQueries } from "@/components/common/stale-queries";
import { ScheduleCreateChoiceDialog, type SelectedRange } from "@/components/schedule/schedule-create-choice-dialog";
import { TeacherLeaveRequestDialog, type LeaveSessionTarget } from "@/components/teacher-leave/teacher-leave-request-dialog";
import { PersonalEventDialog } from "@/components/schedule/personal-event-dialog";
import { usePersonalScheduleEvents } from "@/hooks/queries/use-personal-schedule-events";
import { isPersonalScheduleEvent, nextPersonalEventSlot } from "@/lib/personal-event-schedule";
import type { PersonalEvent } from "@/services/personal-event.service";
import { useAuthStore } from "@/stores/auth.store";
import {
  useLiveSessions,
  useUpdateLiveSession,
  useDeleteLiveSession,
} from "@/hooks/queries/use-live-sessions";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useCancelSession, useCreateOneOffClassSession } from "@/hooks/queries/use-sessions";
import { oneOffClassSessionDto } from "@/lib/one-off-class-session";
import {
  liveSessionToEvent,
  teacherScheduleClickTarget,
  timetableEntriesToEvents,
  visibleDateRange,
  liveScheduleUpdate,
  toVnWallClock,
  vnWallClockToIso,
} from "@/lib/teacher-schedule-events";
import { classRoomIds } from "@/lib/class-session-room";
import { liveRecordingsHref } from "@/lib/live-recordings-link";
import type { UpdateLiveSessionDTO } from "@/services/live-session.service";
import type { TimetableSourceFilter } from "@/types/class-schedule";
import { summarizeVisibleTeaching } from "./schedule-stats";

/** Shared calendar: persisted class livestreams plus the current teaching timetable. */
export default function TeacherSchedulePage() {
  const { user } = useAuthStore();
  const [detail, setDetail] = useState<ScheduleEvent | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<ScheduleEvent | null>(null);
  const [defaultDate, setDefaultDate] = useState<Date | undefined>();
  const [defaultHour, setDefaultHour] = useState<number | undefined>();
  const [defaultEndTime, setDefaultEndTime] = useState<string>();
  const [range, setRange] = useState<{ from: string; to: string } | undefined>();
  const [source, setSource] = useState<TimetableSourceFilter | undefined>();
  // Round 2 (L3): buổi học cụ thể đang chờ xác nhận huỷ từ hộp thoại chi tiết (null = đóng).
  const [cancelling, setCancelling] = useState<ScheduleEvent | null>(null);
  // Buổi học đang mở hộp "Xin nghỉ buổi này" (null = đóng).
  const [leaveTarget, setLeaveTarget] = useState<LeaveSessionTarget | null>(null);
  // Buổi live đã kết thúc đang chờ xác nhận xoá từ hộp chi tiết (null = đóng).
  const [deletingLive, setDeletingLive] = useState<ScheduleEvent | null>(null);

  const { data: sessionsData, isLoading, isError, refetch } = useLiveSessions(
    user?.id ? { host_id: user.id, page_size: 100 } : undefined
  );
  const {
    data: timetableEntries,
    isPending: timetablePending,
    isError: timetableError,
    refetch: refetchTimetable,
  } = useMyTimetableEntries(range, source);
  const cancelSession = useCancelSession(cancelling?.cancelTarget?.classId ?? "");
  const createClassSession = useCreateOneOffClassSession();
  const updateLiveSession = useUpdateLiveSession();
  const deleteLiveSession = useDeleteLiveSession();

  const liveEvents: ScheduleEvent[] = useMemo(() => {
    // Phòng đã gắn vào một buổi lớp thì buổi lớp đã có nút "Vào phòng": không vẽ thêm khối live trùng.
    const attachedRooms = classRoomIds(timetableEntries?.entries ?? []);
    // C3: buổi live đã kết thúc có nút "Xem bản ghi" trong hộp thoại chi tiết.
    return (sessionsData?.sessions ?? [])
      .filter((s) => !attachedRooms.has(s.id))
      .map((s) => ({ ...liveSessionToEvent(s), recordingsUrl: liveRecordingsHref(s) }));
  }, [sessionsData, timetableEntries]);
  const classEvents: ScheduleEvent[] = useMemo(
    () =>
      timetableEntriesToEvents(timetableEntries?.entries ?? [], {
        range,
        cancelled: timetableEntries?.cancelled,
      }),
    [timetableEntries, range]
  );
  const events = useMemo(() => [...liveEvents, ...classEvents], [liveEvents, classEvents]);
  // Việc riêng chỉ để vẽ và sửa: không tính vào giờ dạy / số buổi ở `events`.
  const { events: personalEvents, find: findPersonal, isError: personalError, data: personalData, refetch: refetchPersonal } = usePersonalScheduleEvents(range);
  // Như trang học viên: chỉ báo khi chưa có dữ liệu nào; lỗi làm mới nền mà còn cache thì giữ lịch đang xem.
  const personalFailed = personalError && personalData === undefined;
  const personalStale = staleQueries([{ isError: personalError, data: personalData, refetch: refetchPersonal }]);
  // `event` null = thêm việc riêng mới (nút "Thêm việc riêng"); có giá trị = xem/sửa/xoá việc vừa bấm trên lịch.
  const [personalDialog, setPersonalDialog] = useState<{ open: boolean; event: PersonalEvent | null; date: Date; hour: number; endTime?: string }>({ open: false, event: null, date: new Date(), hour: 9 });
  // Khoảng vừa kéo chọn trên lịch, chờ giảng viên chọn tạo buổi học cho lớp hay lịch riêng (null = đóng).
  const [pendingRange, setPendingRange] = useState<SelectedRange | null>(null);
  const calendarEvents = useMemo(() => [...events, ...personalEvents], [events, personalEvents]);
  // Khối "Hôm nay" + đơn vắng chờ duyệt ở màn đầu (chỉ đọc total).
  const today = useTeacherScheduleToday(liveEvents, source);
  const { data: pendingAbsences } = useTeacherAbsenceRequests({ status: "pending", page_size: 1 });

  // QA-B-13: chỉ tính buổi nằm trong khoảng lịch đang xem, nhãn nói rõ phạm vi.
  const visibleSummary = useMemo(() => summarizeVisibleTeaching(events, range), [events, range]);

  // QA vòng 2 (D8): lịch giảng dạy từng hiện nhãn góc học sinh ("THỜI GIAN HỌC", "NHIỆM VỤ HOÀN
  // THÀNH", "HIỆU SUẤT TẬP TRUNG") với 2 số luôn bằng 0. Chỉ giữ số liệu có nguồn thật.
  const stats: ScheduleStat[] = useMemo(
    () => [
      {
        key: "teaching-hours",
        label: "Giờ dạy trong khoảng đang xem",
        shortLabel: "Giờ dạy",
        value: `${visibleSummary.hours.toLocaleString("vi-VN")} giờ`,
        icon: <Clock className="h-5 w-5 text-primary-500" />,
      },
      {
        key: "sessions",
        label: "Số buổi trong khoảng đang xem",
        shortLabel: "Số buổi",
        value: `${visibleSummary.sessions} buổi`,
        icon: <CalendarCheck className="h-5 w-5 text-green-500" />,
      },
    ],
    [visibleSummary]
  );

  const handleRangeChange = useCallback((start: Date, end: Date) => {
    const next = visibleDateRange(start, end);
    // FullCalendar gọi datesSet cả khi render lại cùng khoảng: giữ nguyên tham chiếu để không gọi lại API.
    setRange((prev) => (prev && prev.from === next.from && prev.to === next.to ? prev : next));
  }, []);

  const handleEventClick = useCallback((event: ScheduleEvent) => {
    if (isPersonalScheduleEvent(event)) { setPersonalDialog((current) => ({ ...current, open: true, event: findPersonal(event) ?? null })); return; }
    if (teacherScheduleClickTarget(event) === "detail") { setDetail(event); return; }
    setEditingEvent(event);
    setDefaultDate(undefined);
    setDefaultHour(undefined);
    setDefaultEndTime(undefined);
    setDialogOpen(true);
  }, [findPersonal]);

  const handleSave = useCallback(
    async (data: EventFormData, eventId?: string) => {
      const location = data.location.trim();
      if (eventId) {
        const dto: UpdateLiveSessionDTO = {
          title: data.title,
          description: data.description || undefined,
          // Chuỗi rỗng = xoá phòng đã lưu (backend quy ước), nên luôn gửi.
          location,
        };
        // Form trả giờ theo trường LOCAL (= giờ VN đang hiển thị): `liveScheduleUpdate` đổi sang RFC3339 +07:00 để máy
        // ngoài múi giờ VN không gửi sai khoảnh khắc, và chỉ gửi phần lịch thật sự đổi.
        Object.assign(dto, liveScheduleUpdate(events.find((e) => e.id === eventId), data));
        await updateLiveSession.mutateAsync({ id: eventId, dto });
        return;
      }
      if (!data.classId) return;
      // Buổi lẻ/buổi bù của một lớp là buổi học thật (điểm danh, phòng tự mở T-15, thông báo), không phải phiên live trần.
      await createClassSession.mutateAsync({ classId: data.classId, data: oneOffClassSessionDto(data) });
    },
    [createClassSession, updateLiveSession, events]
  );

  const handleDelete = useCallback(
    async (eventId: string) => {
      await deleteLiveSession.mutateAsync(eventId);
    },
    [deleteLiveSession]
  );

  // Việc riêng (nhắc việc, họp, ...) không phải buổi học: hộp thoại riêng, mặc định giờ tròn kế tiếp hôm nay.
  const openNewPersonalEvent = () => {
    const slot = nextPersonalEventSlot(toVnWallClock(new Date()));
    setPersonalDialog({ open: true, event: null, ...slot, endTime: undefined });
  };

  const pickSessionForRange = ({ start, end }: SelectedRange) => {
    setPendingRange(null);
    setEditingEvent(null);
    setDefaultDate(start);
    setDefaultHour(start.getHours());
    setDefaultEndTime(format(end, "HH:mm"));
    setDialogOpen(true);
  };

  const pickPersonalForRange = ({ start, end }: SelectedRange) => {
    setPendingRange(null);
    // Kéo tới nửa đêm hôm sau cho "00:00": việc riêng cùng ngày nên kết thúc 23:59.
    const endTime = format(end, "yyyy-MM-dd") === format(start, "yyyy-MM-dd") ? format(end, "HH:mm") : "23:59";
    setPersonalDialog({ open: true, event: null, date: start, hour: start.getHours(), endTime });
  };

  const openNewSession = () => {
    setEditingEvent(null);
    const next = new Date();
    next.setHours(next.getHours() + 1, 0, 0, 0);
    if (next.getHours() >= 23) { next.setDate(next.getDate() + 1); next.setHours(9, 0, 0, 0); }
    setDefaultDate(next);
    setDefaultHour(next.getHours());
    setDefaultEndTime(undefined);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      <TeacherPageHeader
        className="mb-0"
        title={`${getGreeting(today.now)}, ${user?.name || "bạn"}`}
        description={formatToday(today.now)}
        actions={
          <div className="flex flex-wrap gap-2">
            <StartClassNowButton className="min-h-[44px] gap-1 sm:min-h-0" />
            <Button variant="outline" onClick={openNewSession} className="min-h-[44px] gap-1 sm:min-h-0">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Thêm buổi học lẻ / buổi bù
            </Button>
            <Button variant="outline" onClick={openNewPersonalEvent} className="min-h-[44px] gap-1 sm:min-h-0">
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              Thêm việc riêng
            </Button>
          </div>
        }
      />
      <TeacherScheduleOverview today={today} stats={stats} statsLoading={isLoading || (timetablePending && !timetableError)} pendingAbsences={pendingAbsences?.total} onOpenLive={handleEventClick} calendarAnchor="#lich-giang-day" />
      {personalStale.isStale && <StaleDataNotice resourceLabel="việc riêng" onRetry={personalStale.retry} />}
      {isLoading && <p className="mb-3 text-sm text-muted-foreground">Đang tải lịch dạy...</p>}
      {(isError || timetableError || personalFailed) && <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">Chưa tải được đầy đủ lịch. <Button variant="link" className="h-auto p-0 text-inherit underline" onClick={() => { if (isError) void refetch(); if (timetableError) void refetchTimetable(); if (personalFailed) void refetchPersonal(); }}>Thử lại</Button></p>}
      {/* Neo cho "+ N buổi nữa" ở khối Hôm nay; scroll-mt chừa chỗ cho thanh trên cùng. */}
      <div id="lich-giang-day" className="scroll-mt-20">
      <WeekCalendarGrid
        events={calendarEvents}
        heading="Lịch giảng dạy"
        // Trang đã có h1 (lời chào) nên tiêu đề lịch là h2.
        headingLevel="h2"
        eventMaxStack={2}
        // Mobile mở sẵn chế độ "Danh sách" (nhóm theo ngày) thay cho lưới giờ một cột.
        agendaView
        loading={isLoading || (timetablePending && !timetableError)}
        selectable
        editable
        onSelectMore={(start, end) => setPendingRange({ start, end })}
        onEventChange={async (id, start, end) => {
          await updateLiveSession.mutateAsync({ id, dto: { scheduled_at: vnWallClockToIso(new Date(start)), scheduled_end_at: vnWallClockToIso(new Date(end)) } });
        }}
        onEventClick={handleEventClick}
        onRangeChange={handleRangeChange}
        renderEventTooltip={(event) =>
          teacherScheduleClickTarget(event) === "detail" ? (
            <ScheduleEventTooltip event={event} readOnly />
          ) : (
            <ScheduleEventTooltip event={event} editable onEdit={handleEventClick} />
          )
        }
        headerActions={<TeacherScheduleSourceFilter value={source} onChange={setSource} />}
      />
      </div>

      <ScheduleCreateChoiceDialog range={pendingRange} onOpenChange={(open) => { if (!open) setPendingRange(null); }} onPickSession={pickSessionForRange} onPickPersonal={pickPersonalForRange} />
      <PersonalEventDialog open={personalDialog.open} onOpenChange={(open) => setPersonalDialog((current) => ({ ...current, open }))} event={personalDialog.event} defaultDate={personalDialog.date} defaultHour={personalDialog.hour} defaultEndTime={personalDialog.endTime} />
      <ScheduleEventDetailDialog
        event={detail}
        open={!!detail}
        onOpenChange={open => { if (!open) setDetail(null); }}
        onCancelSession={(event) => { setDetail(null); setCancelling(event); }}
        onRequestLeave={(event) => {
          const target = event.cancelTarget;
          if (!target) return;
          setDetail(null);
          setLeaveTarget({
            sessionId: target.sessionId,
            classId: target.classId,
            personalClass: target.personalClass,
            label: `${event.title} · ${format(new Date(event.startTime), "dd/MM/yyyy")} · ${format(new Date(event.startTime), "HH:mm")}–${format(new Date(event.endTime), "HH:mm")}`,
          });
        }}
        onDeleteLiveSession={(event) => { setDetail(null); setDeletingLive(event); }}
        viewer="teacher"
      />
      <TeacherLeaveRequestDialog open={leaveTarget !== null} onOpenChange={(open) => { if (!open) setLeaveTarget(null); }} target={leaveTarget} />
      <ConfirmDialog
        open={deletingLive !== null}
        onOpenChange={(next) => { if (!next && !deleteLiveSession.isPending) setDeletingLive(null); }}
        title="Xoá buổi live?"
        description={
          deletingLive
            ? `Buổi "${deletingLive.title}" sẽ bị xoá khỏi lịch dạy, kèm cả bản ghi của buổi (học viên không xem lại được nữa).`
            : undefined
        }
        confirmLabel="Xoá buổi live"
        cancelLabel="Giữ lại"
        destructive
        pending={deleteLiveSession.isPending}
        onConfirm={() => {
          if (!deletingLive) return;
          deleteLiveSession.mutate(deletingLive.id, { onSettled: () => setDeletingLive(null) });
        }}
      />
      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(next) => { if (!next && !cancelSession.isPending) setCancelling(null); }}
        title="Huỷ buổi học?"
        description={
          cancelling
            ? `Buổi "${cancelling.title}" (${format(new Date(cancelling.startTime), "HH:mm")}–${format(new Date(cancelling.endTime), "HH:mm")}, ${format(new Date(cancelling.startTime), "dd/MM/yyyy")}) sẽ chuyển sang "Đã huỷ" và lịch nhắc học của buổi cũng ngừng. Học viên sẽ không điểm danh được buổi này.`
            : undefined
        }
        confirmLabel="Huỷ buổi học"
        cancelLabel="Giữ lại"
        destructive
        pending={cancelSession.isPending}
        onConfirm={() => {
          const target = cancelling?.cancelTarget;
          if (!target) return;
          cancelSession.mutate({ sessionId: target.sessionId }, { onSettled: () => setCancelling(null) });
        }}
      />
      <ScheduleEventFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        event={editingEvent}
        defaultDate={defaultDate}
        defaultHour={defaultHour}
        defaultEndTime={defaultEndTime}
        onSave={handleSave}
        onDelete={handleDelete}
        sessionActions={editingEvent && (() => {
          const session = sessionsData?.sessions.find(item => item.id === editingEvent.id);
          return session ? <LiveSessionLaunch key={session.id} id={session.id} status={session.status} /> : null;
        })()}
      />
    </div>
  );
}
