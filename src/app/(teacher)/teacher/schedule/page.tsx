"use client";

import { useCallback, useMemo, useState } from "react";
import { format } from "date-fns";
import { CalendarCheck, Clock, Plus } from "lucide-react";
import { LiveSessionLaunch } from "@/components/teacher/live-session-launch";
import { TeacherScheduleSourceFilter } from "@/components/teacher/teacher-schedule-source-filter";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import WeekCalendarGrid from "@/components/schedule/week-calendar-grid";
import ScheduleEventDetailDialog from "@/components/schedule/schedule-event-detail-dialog";
import ScheduleEventTooltip from "@/components/schedule/schedule-event-tooltip";
import ScheduleEventFormDialog from "@/components/schedule/schedule-event-form-dialog";
import type { ScheduleEvent, ScheduleStat } from "@/components/schedule/week-calendar-grid";
import type { EventFormData } from "@/components/schedule/schedule-event-form-dialog";
import { useAuthStore } from "@/stores/auth.store";
import {
  useLiveSessions,
  useCreateLiveSession,
  useUpdateLiveSession,
  useDeleteLiveSession,
} from "@/hooks/queries/use-live-sessions";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useCancelSession } from "@/hooks/queries/use-sessions";
import {
  liveSessionToEvent,
  teacherScheduleClickTarget,
  timetableEntriesToEvents,
  visibleDateRange,
  vnWallClockToIso,
} from "@/lib/teacher-schedule-events";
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
  // Buổi live đã kết thúc đang chờ xác nhận xoá từ hộp chi tiết (null = đóng).
  const [deletingLive, setDeletingLive] = useState<ScheduleEvent | null>(null);

  const { data: sessionsData, isLoading, isError, refetch } = useLiveSessions(
    user?.id ? { host_id: user.id, page_size: 100 } : undefined
  );
  const { data: timetableEntries, isError: timetableError, refetch: refetchTimetable } = useMyTimetableEntries(range, source);
  const cancelSession = useCancelSession(cancelling?.cancelTarget?.classId ?? "");
  const createLiveSession = useCreateLiveSession();
  const updateLiveSession = useUpdateLiveSession();
  const deleteLiveSession = useDeleteLiveSession();

  const liveEvents: ScheduleEvent[] = useMemo(
    // C3: buổi live đã kết thúc có nút "Xem bản ghi" trong hộp thoại chi tiết.
    () => (sessionsData?.sessions ?? []).map((s) => ({ ...liveSessionToEvent(s), recordingsUrl: liveRecordingsHref(s) })),
    [sessionsData]
  );
  const classEvents: ScheduleEvent[] = useMemo(
    () =>
      timetableEntriesToEvents(timetableEntries?.entries ?? [], {
        range,
        cancelled: timetableEntries?.cancelled,
      }),
    [timetableEntries, range]
  );
  const events = useMemo(() => [...liveEvents, ...classEvents], [liveEvents, classEvents]);

  // QA-B-13: chỉ tính buổi nằm trong khoảng lịch đang xem, nhãn nói rõ phạm vi.
  const visibleSummary = useMemo(() => summarizeVisibleTeaching(events, range), [events, range]);

  // QA vòng 2 (D8): lịch giảng dạy từng hiện nhãn góc học sinh ("THỜI GIAN HỌC", "NHIỆM VỤ HOÀN
  // THÀNH", "HIỆU SUẤT TẬP TRUNG") với 2 số luôn bằng 0. Chỉ giữ số liệu có nguồn thật.
  const stats: ScheduleStat[] = useMemo(
    () => [
      {
        key: "teaching-hours",
        label: "GIỜ DẠY TRONG KHOẢNG ĐANG XEM",
        value: `${visibleSummary.hours.toLocaleString("vi-VN")} giờ`,
        icon: <Clock className="h-5 w-5 text-primary-500" />,
      },
      {
        key: "sessions",
        label: "SỐ BUỔI TRONG KHOẢNG ĐANG XEM",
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
    if (teacherScheduleClickTarget(event) === "detail") { setDetail(event); return; }
    setEditingEvent(event);
    setDefaultDate(undefined);
    setDefaultHour(undefined);
    setDefaultEndTime(undefined);
    setDialogOpen(true);
  }, []);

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
        // Chỉ gửi lịch khi thực sự đổi: backend chặn giờ bắt đầu trong quá khứ, nên gửi lại nguyên giờ
        // cũ của buổi đã quá giờ (nhưng chưa bắt đầu) sẽ làm hỏng cả việc sửa tiêu đề.
        const original = events.find((e) => e.id === eventId);
        const startChanged = !original || new Date(data.startTime).getTime() !== new Date(original.startTime).getTime();
        const endChanged = !original || new Date(data.endTime).getTime() !== new Date(original.endTime).getTime();
        // Form trả giờ theo trường LOCAL (= giờ VN đang hiển thị): đổi sang RFC3339 +07:00 để máy ngoài múi giờ VN
        // không gửi sai khoảnh khắc.
        if (startChanged) dto.scheduled_at = vnWallClockToIso(new Date(data.startTime));
        if (startChanged || endChanged) dto.scheduled_end_at = vnWallClockToIso(new Date(data.endTime));
        await updateLiveSession.mutateAsync({ id: eventId, dto });
        return;
      }
      if (!data.classId) return;
      await createLiveSession.mutateAsync({
        title: data.title,
        description: data.description || undefined,
        class_id: data.classId,
        course_id: data.courseId || undefined,
        scheduled_at: vnWallClockToIso(new Date(data.startTime)),
        scheduled_end_at: vnWallClockToIso(new Date(data.endTime)),
        location: location || undefined,
      });
    },
    [createLiveSession, updateLiveSession, events]
  );

  const handleDelete = useCallback(
    async (eventId: string) => {
      await deleteLiveSession.mutateAsync(eventId);
    },
    [deleteLiveSession]
  );

  return (
    <div>
      {isLoading && <p className="mb-3 text-sm text-muted-foreground">Đang tải lịch dạy...</p>}
      {(isError || timetableError) && <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">Chưa tải được đầy đủ lịch. <button className="underline" onClick={() => { if (isError) void refetch(); if (timetableError) void refetchTimetable(); }}>Thử lại</button></p>}
      <WeekCalendarGrid
        events={events}
        selectable
        editable
        onSelectMore={(start, end) => {
          setEditingEvent(null);
          setDefaultDate(start);
          setDefaultHour(start.getHours());
          setDefaultEndTime(format(end, "HH:mm"));
          setDialogOpen(true);
        }}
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
        headerActions={
          // 390px: bộ lọc + nút không vừa một hàng, trước đây nút "Thêm buổi học" bị cắt ở mép phải. Mobile cho cả cụm
          // chiếm một hàng riêng và xuống dòng; từ sm giữ một hàng như cũ.
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
          <TeacherScheduleSourceFilter value={source} onChange={setSource} />
          <Button
            onClick={() => {
              setEditingEvent(null);
              const next = new Date();
              next.setHours(next.getHours() + 1, 0, 0, 0);
              if (next.getHours() >= 23) { next.setDate(next.getDate() + 1); next.setHours(9, 0, 0, 0); }
              setDefaultDate(next);
              setDefaultHour(next.getHours());
              setDefaultEndTime(undefined);
              setDialogOpen(true);
            }}
            size="sm"
            className="gap-1 rounded-full"
          >
            <Plus className="w-4 h-4" />
            Thêm buổi học lẻ / buổi bù
          </Button>
          </div>
        }
        stats={stats}
      />

      <ScheduleEventDetailDialog
        event={detail}
        open={!!detail}
        onOpenChange={open => { if (!open) setDetail(null); }}
        onCancelSession={(event) => { setDetail(null); setCancelling(event); }}
        onDeleteLiveSession={(event) => { setDetail(null); setDeletingLive(event); }}
      />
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
