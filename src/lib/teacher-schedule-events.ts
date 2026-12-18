/**
 * Dựng sự kiện cho lịch giảng dạy (B-08, B-09).
 *
 * Trước đây trang lịch của giảng viên chỉ vẽ buổi livestream (`useLiveSessions`), nên lịch học lặp
 * tuần của lớp và buổi học cụ thể tạo qua `POST /classes/:id/sessions` không hiện ở đâu cả. Hai nguồn
 * mới đến từ `GET /me/timetable`: lịch lặp tuần (mục có `schedule_id`) và buổi cụ thể (mục có
 * `session_id` + `date`).
 *
 * Quy ước giờ của MỌI sự kiện trên trang này (W2-B): `startTime`/`endTime` là ISO của một Date mà các trường
 * LOCAL (getHours()...) chính là giờ đồng hồ Việt Nam cần hiển thị. Buổi lớp vốn đã vậy (giờ "HH:MM" ghi sẵn,
 * không có múi giờ); buổi livestream là một khoảnh khắc thật nên phải đổi sang giờ VN (`toVnWallClock`), nếu
 * không giảng viên mở máy ngoài múi giờ VN sẽ thấy livestream lệch giờ so với buổi lớp và trang học viên.
 */

import { addDays, addHours, format } from "date-fns";
import type { ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import type { LiveSession } from "@/services/live-session.service";
import type { TimetableEntry, TimetableOccurrence } from "@/types/class-schedule";
import { parseClockTime } from "@/lib/schedule-time";
import { roomOf } from "@/lib/class-session-room";

const pad = (n: number) => String(n).padStart(2, "0");

const VN_TIME_ZONE = "Asia/Ho_Chi_Minh";
const VN_OFFSET = "+07:00";
const vnFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: VN_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Khoảnh khắc `instant` → Date có trường LOCAL bằng giờ đồng hồ Việt Nam của khoảnh khắc đó. */
export function toVnWallClock(instant: Date): Date {
  const p: Record<string, number> = {};
  for (const part of vnFormatter.formatToParts(instant)) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/**
 * Ngược của `toVnWallClock`: Date có trường LOCAL là giờ VN (form nhập giờ) → RFC3339 có offset +07:00 để gửi backend.
 * Không dùng `toISOString()` trực tiếp: nó diễn giải trường local theo múi giờ của trình duyệt nên máy ngoài VN gửi
 * sai khoảnh khắc.
 */
export function vnWallClockToIso(wall: Date): string {
  const date = `${wall.getFullYear()}-${pad(wall.getMonth() + 1)}-${pad(wall.getDate())}`;
  return `${date}T${pad(wall.getHours())}:${pad(wall.getMinutes())}:${pad(wall.getSeconds())}${VN_OFFSET}`;
}

function statusOf(status: LiveSession["status"]): ScheduleEvent["status"] {
  if (status === "live") return "ongoing";
  if (status === "ended") return "completed";
  return "upcoming";
}

/**
 * Cắt giờ kết thúc về cuối ngày của giờ bắt đầu (cả hai là ISO của Date có trường LOCAL = giờ đồng hồ hiển thị).
 * Khối trên lưới giờ chỉ vẽ trong MỘT ngày: FullCalendar trải sự kiện kéo qua nhiều ngày thành cột kín từ 00:00 đến 24:00
 * ở mọi ngày giữa, đè lên và ép các thẻ thật sang nửa cột (đúng lỗi "khối xanh dài" trên lịch tuần).
 */
export function clampEndToStartDay(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return endIso;
  const nextMidnight = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  return end > nextMidnight ? nextMidnight.toISOString() : endIso;
}

const sameWallDay = (a: Date, b: Date) => dayKey(a) === dayKey(b);

/**
 * Một buổi livestream → sự kiện. Giờ kết thúc: giờ thật khi đã kết thúc, giờ dự kiến GV nhập, hoặc +1 giờ.
 * `ended_at` rơi sang ngày khác là phòng mở rồi quên đóng (cách `scheduled_at` nhiều ngày) nên bị bỏ qua. Giờ dự kiến
 * qua nửa đêm (22:00-01:00) là có chủ ý: vẽ đến 24:00 của ngày bắt đầu và giữ giờ thật ở `fullEndTime`.
 */
export function liveSessionToEvent(s: LiveSession): ScheduleEvent {
  const start = new Date(s.scheduled_at ?? s.created_at);
  const planned = s.scheduled_end_at ? new Date(s.scheduled_end_at) : null;
  const actual = s.ended_at ? new Date(s.ended_at) : null;
  const startWall = toVnWallClock(start);
  const valid = (c: Date | null): c is Date => !!c && !Number.isNaN(c.getTime()) && c > start;
  const validActual = (c: Date | null): c is Date => valid(c) && sameWallDay(toVnWallClock(c), startWall);
  const pick = (first: Date | null, second: Date | null, firstOk: typeof valid, secondOk: typeof valid) =>
    firstOk(first) ? first : secondOk(second) ? second : null;
  const end =
    (s.status === "ended" ? pick(actual, planned, validActual, valid) : pick(planned, actual, valid, validActual)) ??
    addHours(start, 1);
  const startTime = startWall.toISOString();
  const fullEndTime = toVnWallClock(end).toISOString();
  const endTime = clampEndToStartDay(startTime, fullEndTime);
  return {
    id: s.id,
    title: s.title,
    courseId: s.course_id,
    startTime,
    endTime,
    ...(endTime !== fullEndTime ? { fullEndTime } : {}),
    type: "livestream",
    status: statusOf(s.status),
    description: s.description || undefined,
    location: s.location || undefined,
    teacher: "Bạn",
    kind: "livestream",
  };
}

/**
 * Phần lịch (`scheduled_at`/`scheduled_end_at`) cần gửi khi lưu form sửa buổi live: chỉ gửi phần thật sự đổi (backend chặn
 * giờ bắt đầu trong quá khứ, nên gửi lại nguyên giờ cũ sẽ làm hỏng cả việc sửa tiêu đề). Buổi qua nửa đêm có giờ hiển thị
 * đã cắt ở 24:00 (`fullEndTime`) và form không sửa được giờ của nó, nên không bao giờ gửi lại lịch để giờ thật không bị cắt.
 */
export function liveScheduleUpdate(
  original: Pick<ScheduleEvent, "startTime" | "endTime" | "fullEndTime"> | undefined,
  form: { startTime: string; endTime: string },
): { scheduled_at?: string; scheduled_end_at?: string } {
  if (original?.fullEndTime) return {};
  const startChanged = !original || new Date(form.startTime).getTime() !== new Date(original.startTime).getTime();
  const endChanged = !original || new Date(form.endTime).getTime() !== new Date(original.endTime).getTime();
  return {
    ...(startChanged ? { scheduled_at: vnWallClockToIso(new Date(form.startTime)) } : {}),
    ...(startChanged || endChanged ? { scheduled_end_at: vnWallClockToIso(new Date(form.endTime)) } : {}),
  };
}

interface TimetableEventOptions {
  /**
   * Khoảng ngày đang xem (YYYY-MM-DD, gồm cả hai đầu). Có thì lịch lặp tuần được trải thành từng ngày trong khoảng để
   * bỏ được ngày có buổi riêng (đã sửa giờ) hoặc đã huỷ; không có thì vẽ như lịch lặp thuần theo thứ.
   */
  range?: { from: string; to: string };
  /** Buổi sinh từ lịch lặp đã bị huỷ: backend không trả chúng ở `entries`. */
  cancelled?: TimetableOccurrence[];
  /**
   * Người xem. Mặc định (giảng viên): "Bạn" + nhãn nguồn "Cá nhân"/tên tổ chức. `family` (phụ huynh, Q5-PG-08):
   * "Cá nhân" và "Bạn" không có nghĩa với phụ huynh nên bỏ; hiện tên giảng viên và tên tổ chức khi backend trả,
   * còn thiếu thì không in dòng đó. `student` (học viên, QA7 S7-06): cùng nhãn như `family` (lớp của chính mình không phải
   * "Cá nhân" kiểu ghi chú riêng), nhưng KHÔNG đổi quyền thao tác (`cancelTarget` chỉ bỏ với `family`).
   */
  audience?: "family" | "student";
}

/** `teacher` và `tag` của một mục lớp theo người xem (xem `TimetableEventOptions.audience`). */
function classLabels(
  e: Pick<TimetableEntry, "organization_id" | "organization_name" | "teacher_name">,
  audience: TimetableEventOptions["audience"],
): Pick<ScheduleEvent, "teacher" | "tag"> {
  if (audience === "family" || audience === "student") {
    return { teacher: e.teacher_name || undefined, tag: e.organization_name || undefined };
  }
  return { teacher: "Bạn", tag: timetableSourceLabel(e) };
}

const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

/**
 * Nhãn nguồn của lớp trên lịch: "Cá nhân" cho lớp dạy tự do, tên tổ chức cho lớp của tổ chức. Tổ chức đã bị xoá
 * (còn id, mất tên) thì ghi chung "Tổ chức" thay vì để trống, vì lớp đó vẫn không phải lớp cá nhân.
 */
export function timetableSourceLabel(e: Pick<TimetableEntry, "organization_id" | "organization_name">): string {
  if (!e.organization_id) return "Cá nhân";
  return e.organization_name || "Tổ chức";
}

/**
 * Mục thời khoá biểu → sự kiện chỉ xem:
 * - lịch lặp tuần (`schedule_id`, không `session_id`) → theo thứ trong tuần, giới hạn bởi
 *   `effective_from`/`effective_until`;
 * - buổi cụ thể (`session_id` + `date`) → sự kiện một lần ở `date`, đúng giờ thật của buổi.
 * Có `options.range`: buổi sinh từ lịch lặp (có cả hai id) được vẽ theo giờ thật của nó và ngày đó bị bỏ khỏi lịch lặp,
 * ngày có buổi huỷ cũng bị bỏ. Không có `range` thì không biết ngày nào để bỏ nên buổi sinh từ lịch lặp bị
 * lược đi (lịch lặp đã vẽ nó rồi, tránh hiện đôi).
 * Giờ không đọc được thì bỏ mục, không vẽ khối ở toạ độ NaN.
 */
export function timetableEntriesToEvents(entries: TimetableEntry[], options: TimetableEventOptions = {}): ScheduleEvent[] {
  const { range, cancelled = [], audience } = options;

  // Ngày đã có buổi riêng hoặc đã huỷ, theo từng lịch lặp: lịch lặp không được vẽ lại ngày đó.
  const skipDates = new Map<string, Set<string>>();
  const markSkipped = (scheduleId: string | undefined, date: string | undefined) => {
    if (!scheduleId || !date) return;
    const key = date.slice(0, 10);
    const set = skipDates.get(scheduleId) ?? new Set<string>();
    set.add(key);
    skipDates.set(scheduleId, set);
  };
  for (const c of cancelled) markSkipped(c.schedule_id, c.date);
  const weeklyDow = new Map<string, number>();
  for (const e of entries) if (e.schedule_id && !e.session_id) weeklyDow.set(e.schedule_id, e.day_of_week);
  for (const e of entries) {
    if (!e.session_id) continue;
    markSkipped(e.schedule_id, e.date);
    // Buổi dời sang THỨ khác: backend không báo ngày gốc (không có cancelled_occurrences, chỉ trả ngày mới), nên ngày
    // gốc chỉ được suy ra khi CHẮC: ngày lịch lặp lệch ≤ 2 ngày (ngày lặp kia cách ≥ 5 ngày). Lệch 3 ngày (hai ngày lặp
    // cách 3 và 4) hay dời sang cùng thứ của tuần khác thì không chắc: hiện cả bóng lẫn buổi thật, không ẩn nhầm.
    // Cần backend trả ngày gốc để hết mơ hồ.
    const dow = e.schedule_id ? weeklyDow.get(e.schedule_id) : undefined;
    const origin = dow !== undefined && e.date ? nearbyOccurrence(e.date, dow) : undefined;
    if (origin) markSkipped(e.schedule_id, origin);
  }

  const events: ScheduleEvent[] = [];
  for (const e of entries) {
    const start = parseClockTime(e.start_time);
    const end = parseClockTime(e.end_time);
    if (!start || !end) continue;
    const startHHmm = `${pad(start.hours)}:${pad(start.minutes)}`;
    const endHHmm = `${pad(end.hours)}:${pad(end.minutes)}`;

    if (e.schedule_id && !e.session_id) {
      if (range) {
        events.push(...expandWeekly(e, startHHmm, endHHmm, range, skipDates.get(e.schedule_id), audience));
        continue;
      }
      // endRecur của FullCalendar loại trừ ngày cuối nên cộng 1 ngày để ngày hết hạn vẫn có buổi.
      const until = e.effective_until ? format(addDays(new Date(`${e.effective_until}T00:00:00`), 1), "yyyy-MM-dd") : undefined;
      events.push({
        id: `class-schedule-${e.schedule_id}`,
        title: e.class_name || "Lịch học của lớp",
        startTime: new Date(2000, 0, 1, start.hours, start.minutes).toISOString(),
        endTime: new Date(2000, 0, 1, end.hours, end.minutes).toISOString(),
        type: "video",
        status: "upcoming",
        location: e.room || undefined,
        ...classLabels(e, audience),
        kind: "class-schedule",
        weekly: {
          daysOfWeek: [e.day_of_week],
          startTime: startHHmm,
          endTime: endHHmm,
          startRecur: e.effective_from,
          endRecur: until,
        },
      });
    } else if (e.session_id && e.date && (range || !e.schedule_id)) {
      const day = e.date.slice(0, 10);
      const startAt = new Date(`${day}T${startHHmm}:00`);
      const endAt = new Date(`${day}T${endHHmm}:00`);
      if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) continue;
      events.push({
        id: `class-session-${e.session_id}`,
        title: e.topic ? `${e.class_name}: ${e.topic}` : e.class_name || "Buổi học của lớp",
        startTime: startAt.toISOString(),
        endTime: endAt.toISOString(),
        type: "video",
        status: e.status === "completed" ? "completed" : e.status === "in_progress" ? "ongoing" : "upcoming",
        location: e.room || undefined,
        // Ghi chú của buổi (mô tả, "Địa điểm: ..." của buổi lẻ/buổi bù) hiện ở hộp chi tiết.
        description: e.notes?.trim() || undefined,
        ...classLabels(e, audience),
        kind: "class-session",
        room: roomOf(e),
        ...(audience !== "family" && e.status === "scheduled" && e.class_id
          ? { cancelTarget: { classId: e.class_id, sessionId: e.session_id, date: day, startTime: startHHmm, personalClass: !e.organization_id } }
          : {}),
      });
    }
  }
  return events;
}

/** Ngày của thứ `dow` (0 = Chủ nhật) cách `date` tối đa 2 ngày (kể cả chính `date`); không có thì undefined. */
function nearbyOccurrence(date: string, dow: number): string | undefined {
  const d = new Date(`${date.slice(0, 10)}T00:00:00`);
  let offset = (dow - d.getDay() + 7) % 7;
  if (offset > 3) offset -= 7;
  return Math.abs(offset) <= 2 ? dayKey(addDays(d, offset)) : undefined;
}

/** Trải một lịch lặp tuần thành sự kiện một lần cho từng ngày trong `range`, bỏ các ngày trong `skip`. */
function expandWeekly(
  e: TimetableEntry,
  startHHmm: string,
  endHHmm: string,
  range: { from: string; to: string },
  skip?: Set<string>,
  audience?: TimetableEventOptions["audience"],
): ScheduleEvent[] {
  const first = range.from > (e.effective_from ?? "") ? range.from : (e.effective_from ?? range.from);
  const last = e.effective_until && e.effective_until < range.to ? e.effective_until : range.to;
  const out: ScheduleEvent[] = [];
  for (let d = new Date(`${first.slice(0, 10)}T00:00:00`); dayKey(d) <= last.slice(0, 10); d = addDays(d, 1)) {
    if (d.getDay() !== e.day_of_week) continue;
    const day = dayKey(d);
    if (skip?.has(day)) continue;
    out.push({
      id: `class-schedule-${e.schedule_id}-${day}`,
      title: e.class_name || "Lịch học của lớp",
      startTime: new Date(`${day}T${startHHmm}:00`).toISOString(),
      endTime: new Date(`${day}T${endHHmm}:00`).toISOString(),
      type: "video",
      status: "upcoming",
      location: e.room || undefined,
      ...classLabels(e, audience),
      kind: "class-schedule",
    });
  }
  return out;
}

/**
 * Khoảng ngày đang xem của FullCalendar (`end` loại trừ, nửa đêm) → khoảng YYYY-MM-DD gồm cả hai đầu
 * mà `GET /me/timetable` nhận.
 */
export function visibleDateRange(start: Date, end: Date): { from: string; to: string } {
  return { from: format(start, "yyyy-MM-dd"), to: format(addDays(end, -1), "yyyy-MM-dd") };
}

/**
 * Bấm một sự kiện trên lịch dạy: buổi của lớp (lịch lặp) và buổi live ĐÃ KẾT THÚC (có link bản ghi) mở hộp chi tiết
 * chỉ xem, trong đó có "Xem bản ghi"; buổi live chưa kết thúc mở form sửa. Trước đây buổi đã kết thúc cũng mở form
 * sửa (các ô bị khoá) nên giảng viên không có lối vào bản ghi từ lịch dạy.
 */
export function teacherScheduleClickTarget(event: { kind?: string; recordingsUrl?: string }): "detail" | "edit" {
  if (event.kind && event.kind !== "livestream") return "detail";
  return event.recordingsUrl ? "detail" : "edit";
}
