"use client";

/**
 * WeekCalendarGrid — FullCalendar-based calendar with drag-drop, resize,
 * and Google Calendar-style drag-to-select with QuickCreatePopover.
 */

import { useRef, useMemo, useState, useCallback, useEffect } from "react";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, {
  type DateClickArg,
  type EventResizeDoneArg,
} from "@fullcalendar/interaction";
import type {
  EventClickArg,
  EventDropArg,
  EventContentArg,
  DateSelectArg,
} from "@fullcalendar/core";
import { Bell, ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { addDays, addMonths, format, isSameDay, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { vi } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clampEndToStartDay, toVnWallClock } from "@/lib/teacher-schedule-events";
import type { ClassSessionRoom } from "@/lib/class-session-room";
import { defaultCalendarView } from "@/lib/calendar-view";
import { pickCalendarScrollTime } from "./calendar-scroll-time";
import "./calendar.css";
import { ScheduleAgendaList } from "./schedule-agenda-list";
import { OPTIONAL_SCHEDULE_KINDS, SCHEDULE_KINDS } from "./schedule-kind-colors";
import CalendarEventCard, { getEventColor } from "./calendar-event-card";
import ScheduleQuickCreatePopover, {
  type QuickCreateData,
} from "./schedule-quick-create-popover";
import { Label } from "@/components/ui/label";

/** Nút mũi tên/điều hướng tròn nhỏ của thanh lịch. */
const CALENDAR_ICON_BUTTON = "h-[30px] w-[30px] shrink-0 rounded-full";

// ─── Public types ────────────────────────────────────────────────────────────

export interface ScheduleEvent {
  id: string;
  title: string;
  courseId?: string;
  startTime: string;
  endTime: string;
  type: "video" | "livestream" | "hybrid";
  status: "completed" | "ongoing" | "upcoming";
  meetingUrl?: string;
  /** Trang xem lại bản ghi của buổi live đã kết thúc (`/rooms/:id/recordings`, C3); vắng thì không hiện nút. */
  recordingsUrl?: string;
  teacher?: string;
  location?: string;
  description?: string;
  tag?: string;
  participants?: number;
  avatarUrl?: string;
  recurrenceRule?: string;
  /**
   * Nguồn của mục (B-08). Mặc định (vắng) là buổi livestream sửa được; "class-schedule" (lịch lặp tuần
   * của lớp) và "class-session" (buổi học cụ thể của lớp) chỉ để xem — chỉnh ở trang Quản lý lớp;
   * "personal-note" là việc riêng của chính người xem (`/me/events`), sửa/xoá bằng PersonalEventDialog.
   */
  kind?: "livestream" | "class-schedule" | "class-session" | "personal-note";
  /**
   * Lịch lặp tuần (B-08) dùng recurring event có sẵn của FullCalendar (daysOfWeek/startTime/endTime), không
   * cần plugin rrule: `daysOfWeek` 0 = Chủ nhật; `startTime`/`endTime` dạng "HH:mm"; `startRecur`/
   * `endRecur` là ngày YYYY-MM-DD (endRecur loại trừ, nên truyền ngày sau ngày hết hạn).
   */
  /**
   * Buổi học cụ thể CHƯA bắt đầu (`status: "scheduled"`) mà người xem có thể huỷ: đủ để gọi
   * `DELETE /classes/:classId/sessions/:sessionId` và kiểm tra lại giờ bắt đầu (giờ VN) lúc bấm. Chỉ có ở "class-session".
   */
  cancelTarget?: { classId: string; sessionId: string; date: string; startTime: string; personalClass?: boolean };
  /**
   * Phòng live của buổi lớp (backend tự tạo từ T-15). Có thì hộp chi tiết hiện "Vào phòng" trong khoảng
   * [bắt đầu - 15 phút, kết thúc + 15 phút] (`canJoinClassRoom`). Chỉ có ở "class-session".
   */
  room?: ClassSessionRoom;
  /**
   * Giờ kết thúc THẬT khi `endTime` bị cắt ở 24:00 để vẽ trong một ngày (buổi qua nửa đêm). `endTime` chỉ để hiển thị:
   * kéo thả giữ nguyên độ dài thật, không cho kéo giãn, và form sửa không gửi lại giờ đã cắt.
   */
  fullEndTime?: string;
  weekly?: {
    daysOfWeek: number[];
    startTime: string;
    endTime: string;
    startRecur?: string;
    endRecur?: string;
  };
}

export interface SelectionInfo {
  start: Date;
  end: Date;
  /** Screen position for popover anchor */
  x: number;
  y: number;
}

interface WeekCalendarGridProps {
  events: ScheduleEvent[];
  editable?: boolean;
  selectable?: boolean;
  snapDuration?: string;
  onCellClick?: (day: Date, hour: number) => void;
  onEventClick?: (event: ScheduleEvent) => void;
  onEventChange?: (eventId: string, newStart: string, newEnd: string) => Promise<void> | void;
  /** Called when user quick-saves from the drag popover */
  onQuickCreate?: (data: QuickCreateData) => void;
  /** Called when user clicks "More options" in the drag popover */
  onSelectMore?: (start: Date, end: Date) => void;
  renderEventTooltip?: (event: ScheduleEvent) => React.ReactNode;
  /** Gọi mỗi khi khoảng ngày đang xem đổi (chuyển tuần/tháng/ngày); `end` loại trừ. */
  onRangeChange?: (start: Date, end: Date) => void;
  headerActions?: React.ReactNode;
  /**
   * Thẻ thống kê dưới lịch. Trang gọi tự đặt nhãn theo vai trò (QA vòng 2, D8): trước đây lưới
   * cứng nhãn góc học sinh ("THỜI GIAN HỌC", "NHIỆM VỤ", "HIỆU SUẤT") ngay cả ở lịch giảng dạy.
   */
  stats?: ScheduleStat[];
  /**
   * Dòng hướng dẫn chọn giờ ở cột trái khi `selectable`. Mặc định là câu của giáo viên (tạo buổi học);
   * lịch học viên chỉ tạo được ghi chú cá nhân nên truyền câu riêng (QA-A-15).
   */
  selectionHelp?: string;
  /** Tiêu đề nhóm bộ lọc ở cột trái. Lịch của con (phụ huynh xem) truyền câu riêng (N-09, QA4 261123). */
  railLabel?: string;
  /**
   * Cấp thẻ của tiêu đề "Lịch học" ở thanh công cụ. Mặc định h1 (trang lịch học viên/giảng viên không có h1 khác);
   * trang đã có h1 riêng (tên con ở trang phụ huynh) truyền "h2" để mỗi trang chỉ có một h1 (Q6-PG-08).
   */
  headingLevel?: "h1" | "h2";
  /** Chữ của tiêu đề ở thanh công cụ. Mặc định "Lịch học"; trang giảng viên truyền "Lịch giảng dạy" cho khớp menu. */
  heading?: string;
  /**
   * Số buổi trùng giờ tối đa xếp cạnh nhau ở chế độ Tuần/Ngày; phần còn lại gộp thành "+N" (FullCalendar
   * `eventMaxStack`). Vắng = hành vi cũ (xếp hết). Lịch giảng dạy bật vì 6-7 lớp cùng giờ bị ép thành sọc không đọc được.
   */
  eventMaxStack?: number;
  /**
   * Thêm chế độ "Danh sách" (nhóm theo ngày) và mở sẵn chế độ này dưới 640px thay cho lưới giờ một cột. Vắng = hành vi
   * cũ (lịch học viên/phụ huynh mở chế độ Ngày ở mobile).
   */
  agendaView?: boolean;
  /** Dữ liệu của khoảng đang xem đang tải lần đầu: chế độ danh sách hiện khung chờ thay vì "Không có buổi nào". */
  loading?: boolean;
}

/** Giá trị ô "Chế độ xem lịch" cho chế độ danh sách; FullCalendar vẫn chạy ngầm ở chế độ Tuần để giữ khoảng ngày. */
const AGENDA_VIEW = "agenda";

const DEFAULT_SELECTION_HELP = "Bấm hoặc kéo trên lịch để chọn giờ cho buổi học mới.";

export interface ScheduleStat {
  key: string;
  label: string;
  /** Nhãn ngắn cho chip số trên màn hình hẹp (vd. "Giờ dạy"); vắng thì dùng `label`. */
  shortLabel?: string;
  value: string;
  icon?: React.ReactNode;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function getEventPosition(
  event: ScheduleEvent,
  startHourOffset = 7
): { top: number; height: number } {
  const start = new Date(event.startTime);
  const end = new Date(event.endTime);
  const SLOT_HEIGHT = 64;
  const startHour = start.getHours() + start.getMinutes() / 60;
  const duration = (end.getTime() - start.getTime()) / 3_600_000;
  return {
    top: (startHour - startHourOffset) * SLOT_HEIGHT,
    height: duration * SLOT_HEIGHT,
  };
}

/**
 * Giờ kết thúc để LƯU sau khi kéo thả: sự kiện bị cắt ở 24:00 giữ độ dài thật (`fullEndTime - startTime`) thay vì độ dài
 * đã cắt, để không ghi đè giờ kết thúc đã lên lịch.
 */
export function movedEnd(original: ScheduleEvent | undefined, newStart: Date, newEnd: Date): Date {
  if (!original?.fullEndTime) return newEnd;
  const duration = new Date(original.fullEndTime).getTime() - new Date(original.startTime).getTime();
  return duration > 0 ? new Date(newStart.getTime() + duration) : newEnd;
}

export function toFcEvents(events: ScheduleEvent[]) {
  return events.map((ev) => {
    const colors = getEventColor(ev);
    const common = {
      id: ev.id,
      title: ev.title,
      backgroundColor: "transparent",
      borderColor: "transparent",
      // Giờ kết thúc hiển thị bị cắt thì kéo giãn sẽ lưu giờ cắt: chỉ cho dời (giữ độ dài thật, xem `movedEnd`).
      durationEditable: !ev.fullEndTime,
      extendedProps: { scheduleEvent: ev, fcColor: colors.fc },
    };
    // Lịch lặp tuần: FullCalendar tự lặp theo thứ trong tuần cho mọi tuần đang xem. Không truyền start/end
    // cùng lúc với daysOfWeek (sẽ thành sự kiện một lần).
    if (ev.weekly) {
      return {
        ...common,
        daysOfWeek: ev.weekly.daysOfWeek,
        startTime: ev.weekly.startTime,
        endTime: ev.weekly.endTime,
        startRecur: ev.weekly.startRecur,
        endRecur: ev.weekly.endRecur,
      };
    }
    return {
      ...common,
      start: ev.startTime,
      // Sự kiện có giờ chỉ vẽ trong ngày bắt đầu: kéo qua nhiều ngày sẽ thành cột kín 00:00-24:00 đè lên thẻ khác.
      end: ev.recurrenceRule ? ev.endTime : clampEndToStartDay(ev.startTime, ev.endTime),
      rrule: ev.recurrenceRule || undefined,
    };
  });
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function WeekCalendarGrid({
  events,
  editable = false,
  selectable = editable,
  snapDuration = "00:15:00",
  onCellClick,
  onEventClick,
  onEventChange,
  onQuickCreate,
  onSelectMore,
  renderEventTooltip,
  onRangeChange,
  headerActions,
  stats,
  selectionHelp = DEFAULT_SELECTION_HELP,
  railLabel = "Lịch của tôi",
  headingLevel = "h1",
  heading = "Lịch học",
  eventMaxStack,
  agendaView = false,
  loading = false,
}: WeekCalendarGridProps) {
  const Heading = headingLevel;
  const calendarRef = useRef<FullCalendar>(null);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  // Popover "+N" của FullCalendar đang mở: tooltip hover của sự kiện bên dưới không được đè lên nó. FullCalendar không
  // báo lúc popover đóng nên theo dõi chính phần tử `.fc-popover` trong lịch.
  const rootRef = useRef<HTMLDivElement>(null);
  const [morePopoverOpen, setMorePopoverOpen] = useState(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof MutationObserver === "undefined") return;
    const sync = () => {
      const open = !!root.querySelector(".fc-popover");
      setMorePopoverOpen(open);
      if (open) setHoveredEventId(null);
    };
    const observer = new MutationObserver(sync);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  const [selection, setSelection] = useState<SelectionInfo | null>(null);

  const [title, setTitle] = useState("");
  const [view, setView] = useState("timeGridWeek");
  const [focusDate, setFocusDate] = useState(() => toVnWallClock(new Date()));
  const [month, setMonth] = useState(() => startOfMonth(toVnWallClock(new Date())));
  const [hiddenKinds, setHiddenKinds] = useState<string[]>([]);
  const changingRef = useRef(false);

  // P-06 / Q20: màn hình hẹp mở ở chế độ Ngày thay vì lưới tuần 7 cột không đọc được. Chỉ chạy một lần khi
  // mount (đọc bề rộng thật sau hydrate); sau đó người dùng tự đổi bằng ô "Chế độ xem lịch".
  useEffect(() => {
    const initial = defaultCalendarView(window.innerWidth);
    if (initial === "timeGridWeek") return;
    if (agendaView) {
      setView(AGENDA_VIEW);
      return;
    }
    calendarRef.current?.getApi().changeView(initial);
    setView(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chọn chế độ mặc định một lần khi mount
  }, []);
  const fcEvents = useMemo(() => toFcEvents(events.filter(event => !hiddenKinds.includes(event.kind ?? "livestream"))).map(event => ({
    ...event,
    editable: editable && (!event.extendedProps.scheduleEvent.kind || event.extendedProps.scheduleEvent.kind === "livestream") && event.extendedProps.scheduleEvent.status === "upcoming",
  })), [events, hiddenKinds, editable]);
  // QA-B-25: cuộn tới buổi sớm nhất trong khoảng đang xem (xem calendar-scroll-time.ts). Chỉ cuộn khi KHOẢNG
  // hoặc GIỜ ĐÍCH đổi (vd vừa chuyển tuần, hay dữ liệu tuần vừa tải về) để không giật lại khi người dùng tự cuộn.
  const [visibleRange, setVisibleRange] = useState<{ start: Date; end: Date; isTimeGrid: boolean } | null>(null);
  const scrollTarget = useMemo(
    () =>
      visibleRange?.isTimeGrid
        ? pickCalendarScrollTime(events.filter(event => !hiddenKinds.includes(event.kind ?? "livestream")), visibleRange)
        : null,
    [events, hiddenKinds, visibleRange]
  );
  const appliedScrollRef = useRef("");
  // Tăng mỗi lần bấm "Hôm nay"/chọn ngày: chế độ danh sách cuộn lại tới mục hôm nay dù khoảng ngày không đổi.
  const [agendaScrollSignal, setAgendaScrollSignal] = useState(0);
  useEffect(() => {
    // Chế độ danh sách: lưới đang ẩn, cuộn lúc này không có tác dụng mà lại đánh dấu "đã cuộn" cho khoảng này.
    if (view === AGENDA_VIEW || !scrollTarget || !visibleRange) return;
    const key = `${visibleRange.start.getTime()}|${scrollTarget}`;
    if (appliedScrollRef.current === key) return;
    appliedScrollRef.current = key;
    calendarRef.current?.getApi().scrollToTime(scrollTarget);
  }, [scrollTarget, visibleRange, view]);
  const changeViewTo = (next: string) => {
    const api = calendarRef.current?.getApi();
    if (next !== AGENDA_VIEW) {
      // Đổi chế độ thì cho phép cuộn lại tới buổi sớm nhất của khoảng mới. Đặt TRƯỚC setView để effect cuộn (chạy
      // ngay sau khi view đổi, kể cả khi React xử lý đồng bộ) thấy cờ đã được xoá.
      appliedScrollRef.current = "";
    }
    setView(next);
    if (next === AGENDA_VIEW) {
      api?.changeView("timeGridWeek");
      return;
    }
    api?.changeView(next);
    // Lưới vừa hiện lại sau khi ẩn ở chế độ danh sách: đo lại kích thước.
    requestAnimationFrame(() => calendarRef.current?.getApi().updateSize());
  };
  const navigate = (date: Date) => {
    calendarRef.current?.getApi().gotoDate(date);
    setAgendaScrollSignal((n) => n + 1);
    setFocusDate(date);
    setMonth(startOfMonth(date));
  };
  const miniStart = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });

  // ── Event rendering ──────────────────────────────────────────────────────

  const renderEventContent = (arg: EventContentArg) => {
    const ev: ScheduleEvent | undefined = arg.event.extendedProps.scheduleEvent;

    // Selection mirror (drag preview) — show time range inside
    if (!ev) {
      const start = arg.event.start;
      const end = arg.event.end;
      if (start && end) {
        const fmt = (d: Date) =>
          `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        return (
          <div className="flex items-center justify-center h-full text-sm font-medium text-blue-700 dark:text-blue-300">
            {fmt(start)} – {fmt(end)}
          </div>
        );
      }
      return null;
    }

    const isHovered = hoveredEventId === ev.id && !morePopoverOpen;

    if (renderEventTooltip) {
      return (
        <TooltipWrapper
          ev={ev}
          isHovered={isHovered}
          onMouseEnter={() => setHoveredEventId(ev.id)}
          onMouseLeave={() => setHoveredEventId(null)}
          tooltip={renderEventTooltip(ev)}
        />
      );
    }

    return (
      <div className="w-full h-full p-0 overflow-hidden">
        <CalendarEventCard event={ev} />
      </div>
    );
  };

  // ── FullCalendar handlers ─────────────────────────────────────────────────

  const handleDateClick = (arg: DateClickArg) => {
    if (!editable || !onCellClick) return;
    onCellClick(arg.date, arg.date.getHours());
  };

  const handleEventClick = (arg: EventClickArg) => {
    const ev: ScheduleEvent = arg.event.extendedProps.scheduleEvent;
    // Lịch lặp tuần (`weekly`) đã được FullCalendar trải thành đúng lần xuất hiện được bấm, nên bản gửi đi là một buổi
    // CỤ THỂ: bỏ `weekly` để hộp thoại tính được "ĐÃ DIỄN RA" cho các tuần đã qua (Q6-PG-04).
    onEventClick?.({
      ...ev,
      weekly: undefined,
      startTime: arg.event.start?.toISOString() ?? ev.startTime,
      endTime: arg.event.end?.toISOString() ?? ev.endTime,
    });
  };

  const handleEventMove = useCallback(async (arg: EventDropArg | EventResizeDoneArg) => {
    const original = events.find(event => event.id === arg.event.id);
    const rollback = () => {
      arg.revert();
      if (original) calendarRef.current?.getApi().getEventById(original.id)?.setDates(original.startTime, original.endTime);
    };
    if (changingRef.current || !onEventChange || !arg.event.start || !arg.event.end) { rollback(); return; }
    changingRef.current = true;
    try { await onEventChange(arg.event.id, arg.event.start.toISOString(), movedEnd(original, arg.event.start, arg.event.end).toISOString()); }
    catch { rollback(); }
    finally { changingRef.current = false; }
  }, [events, onEventChange]);

  /**
   * FullCalendar select callback — fires when user finishes drag-selecting.
   * jsEvent carries mouse coordinates for popover positioning.
   */
  const handleSelect = useCallback((arg: DateSelectArg) => {
    const jsEvent = arg.jsEvent as MouseEvent | null;
    const x = jsEvent?.clientX ?? window.innerWidth / 2;
    const y = jsEvent?.clientY ?? window.innerHeight / 2;
    if (onSelectMore && !onQuickCreate) {
      onSelectMore(arg.start, arg.end);
      calendarRef.current?.getApi().unselect();
    } else if (onQuickCreate) setSelection({ start: arg.start, end: arg.end, x, y });
  }, [onSelectMore, onQuickCreate]);

  const handleUnselect = useCallback(() => {
    // Called by FullCalendar when selection is cleared externally
    setSelection(null);
  }, []);

  // ── Quick create popover callbacks ────────────────────────────────────────

  const handleQuickSave = useCallback(
    (data: QuickCreateData) => {
      onQuickCreate?.(data);
      setSelection(null);
      // Clear FullCalendar's visual selection highlight
      calendarRef.current?.getApi().unselect();
    },
    [onQuickCreate]
  );

  const handleMoreOptions = useCallback(
    (data: QuickCreateData) => {
      onSelectMore?.(data.startTime, data.endTime);
      setSelection(null);
      calendarRef.current?.getApi().unselect();
    },
    [onSelectMore]
  );

  const handleClosePopover = useCallback(() => {
    setSelection(null);
    calendarRef.current?.getApi().unselect();
  }, []);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="school-calendar" ref={rootRef}>
      <div className="calendar-toolbar">
        <div className="calendar-heading"><CalendarDays className="h-5 w-5 text-blue-600" /><Heading>{heading}</Heading></div>
        <Button variant="outline" size="sm" className="h-auto px-3 py-2 text-xs" onClick={() => navigate(toVnWallClock(new Date()))}>Hôm nay</Button>
        <div className="flex items-center">
          <Button variant="ghost" size="icon" className={CALENDAR_ICON_BUTTON} aria-label="Khoảng trước" onClick={() => calendarRef.current?.getApi().prev()}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" className={CALENDAR_ICON_BUTTON} aria-label="Khoảng tiếp theo" onClick={() => calendarRef.current?.getApi().next()}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <h2 className="calendar-title" aria-live="polite">{title}</h2>
        <Select value={view} onValueChange={changeViewTo}>
          <SelectTrigger aria-label="Chế độ xem lịch" className="h-auto w-auto min-w-[7rem] px-3 py-2 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {agendaView && <SelectItem value={AGENDA_VIEW}>Danh sách</SelectItem>}
            <SelectItem value="dayGridMonth">Tháng</SelectItem><SelectItem value="timeGridWeek">Tuần</SelectItem><SelectItem value="timeGridDay">Ngày</SelectItem>
          </SelectContent>
        </Select>
        {headerActions}
      </div>
      <div className="calendar-layout">
        <aside className="calendar-rail" aria-label="Điều hướng lịch">
          <div className="mini-calendar-heading">
            <span>{format(month, "MMMM yyyy", { locale: vi })}</span>
            <Button variant="ghost" size="icon" className={CALENDAR_ICON_BUTTON} aria-label="Tháng trước" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft className="h-3.5 w-3.5" /></Button>
            <Button variant="ghost" size="icon" className={CALENDAR_ICON_BUTTON} aria-label="Tháng sau" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight className="h-3.5 w-3.5" /></Button>
          </div>
          <div className="mini-calendar-days">
            {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(day => <span key={day}>{day}</span>)}
            {Array.from({ length: 42 }, (_, index) => {
              const day = addDays(miniStart, index);
              return <Button key={day.toISOString()} variant="ghost" size="icon" className="p-0 text-[10px] font-normal" aria-label={format(day, "dd/MM/yyyy")} aria-pressed={isSameDay(day, focusDate)} data-outside={!isSameMonth(day, month)} data-today={isSameDay(day, toVnWallClock(new Date()))} onClick={() => navigate(day)}>{day.getDate()}</Button>;
            })}
          </div>
          <p className="calendar-rail-label">{railLabel}</p>
          {SCHEDULE_KINDS.filter(item => !OPTIONAL_SCHEDULE_KINDS.includes(item.key) || events.some(event => event.kind === item.key)).map(item => (
            <Label className="calendar-filter" key={item.key}><Checkbox className="h-3.5 w-3.5 data-[state=checked]:border-[var(--kind-color)] data-[state=checked]:bg-[var(--kind-color)]" style={{ "--kind-color": item.color } as React.CSSProperties} checked={!hiddenKinds.includes(item.key)} onCheckedChange={() => setHiddenKinds(current => current.includes(item.key) ? current.filter(key => key !== item.key) : [...current, item.key])} />{item.label}</Label>
          ))}
          <div className="calendar-reminder-note"><Bell className="h-4 w-4 shrink-0" /><p>Nhắc trước 15 phút và khi đến giờ.<br /><span>Giáo viên · Học sinh · Phụ huynh</span></p></div>
          {selectable && <p className="calendar-rail-help">{selectionHelp}</p>}
        </aside>
        <div className="min-w-0">
        {view === AGENDA_VIEW && visibleRange && (
          <ScheduleAgendaList
            events={events.filter(event => !hiddenKinds.includes(event.kind ?? "livestream"))}
            start={visibleRange.start}
            end={visibleRange.end}
            now={toVnWallClock(new Date())}
            onEventClick={onEventClick}
            loading={loading}
            scrollTodaySignal={agendaScrollSignal}
          />
        )}
        {/* Chế độ danh sách: lưới vẫn mount (ẩn) để giữ khoảng ngày và nút ‹ › điều khiển cùng một tuần. */}
        <div className={view === AGENDA_VIEW ? "fc-custom-wrap calendar-surface hidden" : "fc-custom-wrap calendar-surface"}>
        <FullCalendar
          ref={calendarRef}
          plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin]}
          initialView="timeGridWeek"
          initialDate={focusDate}
          headerToolbar={false}
          dayHeaderContent={arg => arg.view.type === "dayGridMonth" ? arg.text : <div className="calendar-day-heading"><span>{format(arg.date, "EEE", { locale: vi })}</span><strong>{arg.date.getDate()}</strong></div>}
          dayMaxEvents={3}
          eventMaxStack={eventMaxStack}
          locale="vi"
          firstDay={1}
          slotMinTime="00:00:00"
          slotMaxTime="24:00:00"
          slotDuration="00:30:00"
          slotLabelInterval="01:00:00"
          scrollTime="07:00:00"
          scrollTimeReset={false}
          snapDuration={snapDuration}
          height="100%"
          events={fcEvents}
          datesSet={(arg) => {
            setTitle(arg.view.title);
            const date = calendarRef.current?.getApi().getDate() ?? arg.start;
            setFocusDate(current => current.getTime() === date.getTime() ? current : date);
            setMonth(current => current.getTime() === startOfMonth(date).getTime() ? current : startOfMonth(date));
            onRangeChange?.(arg.start, arg.end);
            setVisibleRange(current =>
              current && current.start.getTime() === arg.start.getTime() && current.end.getTime() === arg.end.getTime() && current.isTimeGrid === arg.view.type.startsWith("timeGrid")
                ? current
                : { start: arg.start, end: arg.end, isTimeGrid: arg.view.type.startsWith("timeGrid") }
            );
          }}
          editable={editable}
          droppable={editable}
          eventAllow={info => info.start.getTime() >= toVnWallClock(new Date()).getTime() - 60_000}
          selectable={selectable}
          selectMirror={true}
          unselectAuto={false}
          selectAllow={(info) => {
            // Only allow selection within the same day (single column)
            return info.start.toDateString() === info.end.toDateString() ||
              // Allow if end is midnight of next day (full day selection edge case)
              (info.end.getHours() === 0 && info.end.getMinutes() === 0 &&
                new Date(info.end.getTime() - 1).toDateString() === info.start.toDateString());
          }}
          eventContent={renderEventContent}
          dateClick={onSelectMore || onQuickCreate ? undefined : handleDateClick}
          eventClick={handleEventClick}
          eventDrop={handleEventMove}
          eventResize={handleEventMove}
          select={handleSelect}
          unselect={handleUnselect}
          nowIndicator
          allDaySlot={false}
          slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          buttonText={{
            today: "Hôm nay",
            month: "Tháng",
            week: "Tuần",
            day: "Ngày",
          }}
        />
        </div>
        </div>
      </div>

      {stats && stats.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stats.map((s) => (
            <StatCard key={s.key} icon={s.icon} label={s.label} value={s.value} />
          ))}
        </div>
      )}

      {/* Quick create popover rendered as portal */}
      {selection && (
        <ScheduleQuickCreatePopover
          anchorX={selection.x}
          anchorY={selection.y}
          startTime={selection.start}
          endTime={selection.end}
          onSave={handleQuickSave}
          onMoreOptions={handleMoreOptions}
          onClose={handleClosePopover}
        />
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ icon, label, value }: { icon?: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 bg-card rounded-2xl border px-5 py-4 shadow-sm" data-testid="schedule-stat">
      {icon && <div className="p-2 bg-muted/50 rounded-xl">{icon}</div>}
      <div>
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">{label}</p>
        <p className="text-xl font-bold text-foreground">{value}</p>
      </div>
    </div>
  );
}

/**
 * Tooltip wrapper — Radix Tooltip (portaled) nên thoát khỏi stacking context của FullCalendar và nằm trên các
 * sự kiện khác. Mở/đóng do trang điều khiển (hover thẻ hoặc hover chính tooltip; ẩn khi popover "+N" mở).
 */
function TooltipWrapper({
  isHovered,
  ev,
  onMouseEnter,
  onMouseLeave,
  tooltip,
}: {
  ev: ScheduleEvent;
  isHovered: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  tooltip: React.ReactNode;
}) {
  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip open={isHovered}>
        <TooltipTrigger asChild>
          <div
            className="relative w-full h-full p-0"
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
          >
            <div className="w-full h-full overflow-hidden">
              <CalendarEventCard event={ev} />
            </div>
          </div>
        </TooltipTrigger>
        <TooltipContent
          side="right"
          align="start"
          sideOffset={8}
          collisionPadding={8}
          className="overflow-visible rounded-none bg-transparent p-0 text-foreground"
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
        >
          {tooltip}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
