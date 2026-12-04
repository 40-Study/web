"use client";
import { useState, useMemo, useEffect, useCallback } from "react";
import { Plus, Clock, X, MapPin, Bell, Repeat, Trash2, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput24h } from "@/components/ui/time-input-24h";
import { isValidTime24h } from "@/lib/time-of-day-24h";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { RetryButton } from "@/components/common/retry-button";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useLiveSessions } from "@/hooks/queries/use-live-sessions";
import WeekCalendarGrid, { type ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import ScheduleEventDetailDialog from "@/components/schedule/schedule-event-detail-dialog";
import { classRoomIds } from "@/lib/class-session-room";
import { liveSessionToEvent, timetableEntriesToEvents, visibleDateRange, toVnWallClock } from "@/lib/teacher-schedule-events";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { liveRecordingsHref } from "@/lib/live-recordings-link";
import { staleQueries } from "@/components/common/stale-queries";
import { PageHeader } from "@/components/common/page-header";
import { StudentTodayWidget, type StudentTodaySource } from "@/components/dashboard/student-today-widget";
import { STUDENT_LIVE_PARAMS } from "@/lib/student-today-items";

const EVENT_COLORS = [
  { name: "Toán", bg: "bg-blue-100 dark:bg-blue-500/15", border: "border-blue-300 dark:border-blue-500/30", text: "text-blue-800 dark:text-blue-300", dot: "bg-blue-500" },
  { name: "Văn", bg: "bg-emerald-100 dark:bg-emerald-500/15", border: "border-emerald-300 dark:border-emerald-500/30", text: "text-emerald-800 dark:text-emerald-300", dot: "bg-emerald-500" },
  { name: "Anh", bg: "bg-violet-100 dark:bg-violet-500/15", border: "border-violet-300 dark:border-violet-500/30", text: "text-violet-800 dark:text-violet-300", dot: "bg-violet-500" },
  { name: "Lý", bg: "bg-rose-100 dark:bg-rose-500/15", border: "border-rose-300 dark:border-rose-500/30", text: "text-rose-800 dark:text-rose-300", dot: "bg-rose-500" },
  { name: "Hoá", bg: "bg-amber-100 dark:bg-amber-500/15", border: "border-amber-300 dark:border-amber-500/30", text: "text-amber-800 dark:text-amber-300", dot: "bg-amber-500" },
  { name: "Sinh", bg: "bg-pink-100 dark:bg-pink-500/15", border: "border-pink-300 dark:border-pink-500/30", text: "text-pink-800 dark:text-pink-300", dot: "bg-pink-500" },
  { name: "Sử", bg: "bg-cyan-100 dark:bg-cyan-500/15", border: "border-cyan-300 dark:border-cyan-500/30", text: "text-cyan-800 dark:text-cyan-300", dot: "bg-cyan-500" },
  { name: "Khác", bg: "bg-muted", border: "border-input", text: "text-foreground", dot: "bg-muted-foreground" },
];

const RECURRENCE_OPTIONS = [
  { value: "none", label: "Không lặp lại" },
  { value: "daily", label: "Hàng ngày" },
  { value: "weekly", label: "Hàng tuần" },
  { value: "weekdays", label: "Thứ 2 - Thứ 6" },
];

interface PersonalNote {
  id: string;
  dateStr: string; // YYYY-MM-DD
  startH: number; startM: number;
  endH: number; endM: number;
  title: string;
  description?: string;
  location?: string;
  reminderMin?: number;
  colorIdx: number;
  recurrence?: string;
}


function fmtDate(d: Date) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function FullEventDialog({
  open,
  onOpenChange,
  date,
  hour,
  editingNote,
  onSave,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  date: Date;
  hour: number;
  editingNote?: PersonalNote | null;
  onSave: (note: PersonalNote) => void;
  onDelete?: (id: string) => void;
}) {
  const isEditing = !!editingNote;

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [startTime, setStartTime] = useState(`${String(hour).padStart(2, "0")}:00`);
  const [endTime, setEndTime] = useState(`${String(Math.min(hour + 1, 23)).padStart(2, "0")}:30`);
  const [selectedDate, setSelectedDate] = useState(fmtDate(date));
  const [reminderMin, setReminderMin] = useState("15");
  const [colorIdx, setColorIdx] = useState(0);
  const [recurrence, setRecurrence] = useState("none");

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      if (editingNote) {
        setTitle(editingNote.title);
        setDescription(editingNote.description || "");
        setLocation(editingNote.location || "");
        setStartTime(`${String(editingNote.startH).padStart(2, "0")}:${String(editingNote.startM).padStart(2, "0")}`);
        setEndTime(`${String(editingNote.endH).padStart(2, "0")}:${String(editingNote.endM).padStart(2, "0")}`);
        setSelectedDate(editingNote.dateStr);
        setReminderMin(String(editingNote.reminderMin ?? 15));
        setColorIdx(editingNote.colorIdx);
        setRecurrence(editingNote.recurrence || "none");
      } else {
        setTitle("");
        setDescription("");
        setLocation("");
        setStartTime(`${String(hour).padStart(2, "0")}:00`);
        setEndTime(`${String(Math.min(hour + 1, 23)).padStart(2, "0")}:30`);
        setSelectedDate(fmtDate(date));
        setReminderMin("15");
        setColorIdx(0);
        setRecurrence("none");
      }
    }
  }, [open, editingNote, date, hour]);

  const timesValid = isValidTime24h(startTime) && isValidTime24h(endTime);

  const handleSave = () => {
    if (!title.trim() || !timesValid) return;
    const [sh, sm] = startTime.split(":").map(Number);
    const [eh, em] = endTime.split(":").map(Number);

    onSave({
      id: editingNote?.id || crypto.randomUUID(),
      dateStr: selectedDate,
      startH: sh,
      startM: sm,
      endH: eh,
      endM: em,
      title: title.trim(),
      description: description.trim() || undefined,
      location: location.trim() || undefined,
      reminderMin: parseInt(reminderMin) || undefined,
      colorIdx,
      recurrence: recurrence !== "none" ? recurrence : undefined,
    });
    onOpenChange(false);
  };

  const handleDelete = () => {
    if (editingNote && onDelete) {
      onDelete(editingNote.id);
      onOpenChange(false);
    }
  };

  // Format date for display
  const displayDate = new Date(selectedDate + "T00:00:00");
  const dateLabel = displayDate.toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long" });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 gap-0 overflow-hidden [&>button]:hidden">
        {/* Tiêu đề thật là ô nhập bên dưới; DialogTitle ẩn để hộp thoại có tên truy cập. */}
        <DialogTitle className="sr-only">{title.trim() || "Thêm lịch học"}</DialogTitle>
        {/* Header */}
        <div className={cn("px-5 pt-5 pb-4", EVENT_COLORS[colorIdx].bg)}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <Input
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Tên môn học / Nội dung học"
                className="text-lg font-semibold border-0 bg-transparent px-0 h-auto focus-visible:ring-0 placeholder:text-muted-foreground"
                autoFocus
              />
              <p className="text-sm text-muted-foreground mt-1">{dateLabel}</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Đóng"
              onClick={() => onOpenChange(false)}
              className="h-8 w-8 rounded-full hover:bg-black/10"
            >
              <X className="h-5 w-5 text-muted-foreground" />
            </Button>
          </div>
        </div>

        {/* Content */}
        <div className="px-5 py-4 space-y-4">
          {/* Date & Time */}
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-muted-foreground shrink-0" />
            <div className="flex items-center gap-2 flex-1">
              <div className="min-w-0 flex-1">
                <Input
                  type="date"
                  value={selectedDate}
                  onChange={e => setSelectedDate(e.target.value)}
                  className="h-9 px-3"
                />
              </div>
              <div className="w-24 shrink-0">
                <TimeInput24h
                  aria-label="Giờ bắt đầu"
                  value={startTime}
                  className="h-9 px-3"
                  onValueChange={(v) => {
                    setStartTime(v);
                    if (!isValidTime24h(v) || !isValidTime24h(endTime)) return;
                    const [sh, sm] = v.split(":").map(Number);
                    const [eh, em] = endTime.split(":").map(Number);
                    if (sh * 60 + sm >= eh * 60 + em) {
                      const newEnd = Math.min(sh + 1, 23);
                      setEndTime(`${String(newEnd).padStart(2, "0")}:${String(sm).padStart(2, "0")}`);
                    }
                  }}
                />
              </div>
              <span className="text-muted-foreground">–</span>
              <div className="w-24 shrink-0">
                <TimeInput24h aria-label="Giờ kết thúc" value={endTime} className="h-9 px-3" onValueChange={setEndTime} />
              </div>
            </div>
          </div>

          {/* Recurrence */}
          <div className="flex items-center gap-3">
            <Repeat className="h-5 w-5 text-muted-foreground shrink-0" />
            <Select value={recurrence} onValueChange={setRecurrence}>
              <SelectTrigger className="h-9 text-sm border-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RECURRENCE_OPTIONS.map(opt => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Location */}
          <div className="flex items-center gap-3">
            <MapPin className="h-5 w-5 text-muted-foreground shrink-0" />
            <Input
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="Phòng học (VD: A101, Online)"
              className="h-9 text-sm border-border"
            />
          </div>

          {/* Reminder */}
          <div className="flex items-center gap-3">
            <Bell className="h-5 w-5 text-muted-foreground shrink-0" />
            <Select value={reminderMin} onValueChange={setReminderMin}>
              <SelectTrigger className="h-9 text-sm border-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Không nhắc nhở</SelectItem>
                <SelectItem value="5">5 phút trước</SelectItem>
                <SelectItem value="10">10 phút trước</SelectItem>
                <SelectItem value="15">15 phút trước</SelectItem>
                <SelectItem value="30">30 phút trước</SelectItem>
                <SelectItem value="60">1 giờ trước</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Subject Color */}
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-muted-foreground shrink-0" />
            <div className="flex flex-wrap gap-2">
              {EVENT_COLORS.map((c, i) => (
                <Button
                  key={i}
                  type="button"
                  variant="outline"
                  onClick={() => setColorIdx(i)}
                  className={cn(
                    "h-auto gap-1.5 rounded-full px-2.5 py-1 text-xs shadow-none",
                    c.bg, c.text, c.border, "border",
                    colorIdx === i && "ring-2 ring-offset-1 ring-muted-foreground/60"
                  )}
                >
                  {c.name}
                </Button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div className="flex items-start gap-3">
            <div className="h-5 w-5 shrink-0 mt-2" />
            <Textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Ghi chú (bài tập, nội dung cần chuẩn bị...)"
              rows={2}
              className="text-sm border-border resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t bg-muted/50">
          {isEditing && onDelete ? (
            <Button
              variant="ghost"
              onClick={handleDelete}
              className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:text-red-300 dark:hover:bg-red-500/10"
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Xoá
            </Button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Huỷ
            </Button>
            <Button onClick={handleSave} disabled={!title.trim() || !timesValid}>
              {isEditing ? "Cập nhật" : "Thêm lịch"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────


/**
 * Nguồn mà khối "Hôm nay" tự báo lỗi ở trang này. Buổi live do trang báo (cùng `STUDENT_LIVE_PARAMS`, cùng khoá cache);
 * thời khoá biểu của khối là khoảng hôm nay..+7, khác khoá với tuần đang xem nên khối tự báo.
 */
const TODAY_WIDGET_OWN_SOURCES: readonly StudentTodaySource[] = ["timetable", "assignments", "attendances"];

export default function SchedulePage() {
  const today = useMemo(() => toVnWallClock(new Date()), []);
  const [range, setRange] = useState<{ from: string; to: string }>();
  const [notes, setNotes] = useState<PersonalNote[]>([]);
  const [detail, setDetail] = useState<ScheduleEvent | null>(null);
  const [fullDialog, setFullDialog] = useState<{ open: boolean; date: Date; hour: number; editingNote?: PersonalNote | null }>({ open: false, date: today, hour: 9 });
  const { data: timetable, isLoading, isError, refetch: refetchTimetable } = useMyTimetableEntries(range);
  const { data: sessions, isError: liveError, refetch: refetchLive } = useLiveSessions(STUDENT_LIVE_PARAMS);
  // Q9-STU-02: chỉ báo lỗi khi nguồn lỗi chưa có dữ liệu cache; "Thử lại" gọi lại đúng nguồn đang lỗi.
  const timetableFailed = isError && timetable === undefined;
  const liveFailed = liveError && sessions === undefined;
  // Q10 #148 H1: refetch nền lỗi mà còn dữ liệu cache thì giữ lịch đang xem + MỘT thông báo "Thử lại" cho cả hai nguồn.
  const stale = staleQueries([
    { isError, data: timetable, refetch: refetchTimetable },
    { isError: liveError, data: sessions, refetch: refetchLive },
  ]);
  const retryLoad = () => Promise.all([timetableFailed && refetchTimetable(), liveFailed && refetchLive()]);
  const handleRange = useCallback((start: Date, end: Date) => {
    const next = visibleDateRange(start, end);
    setRange(current => current?.from === next.from && current?.to === next.to ? current : next);
  }, []);
  const events = useMemo(() => {
    const classEvents = timetableEntriesToEvents(timetable?.entries ?? [], { range, cancelled: timetable?.cancelled, audience: "student" }).map(event => ({ ...event, teacher: undefined }));
    // Phòng đã gắn vào một buổi lớp thì buổi lớp đã có nút "Vào phòng": không vẽ thêm khối live trùng.
    const attachedRooms = classRoomIds(timetable?.entries ?? []);
    const liveEvents = (sessions?.sessions ?? []).filter(session => !attachedRooms.has(session.id)).map(session => ({ ...liveSessionToEvent(session), teacher: undefined, room: { sessionId: session.id, status: session.status }, recordingsUrl: liveRecordingsHref(session) }));
    const personal: ScheduleEvent[] = notes.map(note => ({ id: note.id, title: note.title, startTime: new Date(`${note.dateStr}T${String(note.startH).padStart(2,"0")}:${String(note.startM).padStart(2,"0")}:00`).toISOString(), endTime: new Date(`${note.dateStr}T${String(note.endH).padStart(2,"0")}:${String(note.endM).padStart(2,"0")}:00`).toISOString(), type: "hybrid", kind: "personal-note", status: "upcoming", location: note.location, description: note.description }));
    return [...classEvents, ...liveEvents, ...personal];
  }, [timetable, range, sessions, notes]);
  // Lề trang như các trang học viên khác (trước đây lịch dính sát mép sidebar/màn hình).
  return <div className="mx-auto w-full max-w-[1600px] space-y-4 px-3 py-4 sm:px-4 lg:px-6">
    <PageHeader title="Lịch học" description="Buổi học của lớp, buổi live và ghi chú cá nhân của bạn." />
    {/* Khối "Hôm nay" (check-in, vào live, bài đến hạn) không phụ thuộc tuần đang xem; trống thì ẩn. */}
    <StudentTodayWidget reportSources={TODAY_WIDGET_OWN_SOURCES} collapsibleOnMobile />
    {isLoading && <p role="status" className="mb-2 text-xs text-muted-foreground">Đang tải lịch học…</p>}
    {(timetableFailed || liveFailed) && <p role="alert" className="mb-2 flex flex-wrap items-center gap-2 text-sm text-red-600">Chưa tải được đầy đủ lịch học. <RetryButton asLink onRetry={retryLoad} className="min-h-[44px] font-medium underline disabled:opacity-60 sm:min-h-0" /></p>}
    {stale.isStale && <StaleDataNotice resourceLabel="lịch học" onRetry={stale.retry} />}
    {/* QA-A-15: học viên chỉ tạo được ghi chú cá nhân, không tạo buổi học như giáo viên. */}
    {/* Như lịch giảng dạy: buổi trùng giờ gộp "+N", mobile mở sẵn dạng danh sách theo ngày. */}
    <WeekCalendarGrid events={events} loading={isLoading} heading="Thời khoá biểu" headingLevel="h2" eventMaxStack={2} agendaView selectable selectionHelp="Bấm hoặc kéo trên lịch để thêm ghi chú cá nhân." onRangeChange={handleRange}
      onSelectMore={start => setFullDialog({ open: true, date: start, hour: start.getHours(), editingNote: null })}
      onEventClick={event => { const note = notes.find(item => item.id === event.id); if (note) setFullDialog({ open: true, date: new Date(`${note.dateStr}T00:00:00`), hour: note.startH, editingNote: note }); else setDetail(event); }}
      headerActions={<Button size="sm" variant="outline" className="rounded-lg gap-1.5" onClick={() => setFullDialog({ open: true, date: today, hour: today.getHours(), editingNote: null })}><Plus className="h-4 w-4" />Ghi chú</Button>}
    />
    <FullEventDialog open={fullDialog.open} onOpenChange={open => setFullDialog(current => ({ ...current, open }))} date={fullDialog.date} hour={fullDialog.hour} editingNote={fullDialog.editingNote} onSave={note => setNotes(current => [...current.filter(item => item.id !== note.id), note])} onDelete={id => setNotes(current => current.filter(item => item.id !== id))} />
    <ScheduleEventDetailDialog event={detail} open={!!detail} onOpenChange={open => { if (!open) setDetail(null); }} />
  </div>;
}
