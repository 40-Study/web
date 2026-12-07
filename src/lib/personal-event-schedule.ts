/**
 * Việc riêng của người dùng (`GET /me/events`) vẽ lên lịch cạnh buổi học của lớp, nhưng khác hẳn về màu (kind
 * "personal-note", màu hổ phách) và luôn mở hộp thoại riêng để xem / sửa / xoá qua `personalEventService`.
 *
 * Quy ước giờ như mọi sự kiện lịch: `startTime`/`endTime` là ISO của Date có trường LOCAL = giờ đồng hồ Việt Nam.
 */

import { format } from "date-fns";
import type { ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import { toVnWallClock, vnWallClockToIso } from "@/lib/teacher-schedule-events";
import type { CreatePersonalEventDTO, PersonalEvent } from "@/services/personal-event.service";

export const PERSONAL_EVENT_KIND = "personal-note" as const;

export const isPersonalScheduleEvent = (event: { kind?: string }) => event.kind === PERSONAL_EVENT_KIND;

/** Khoảng ngày YYYY-MM-DD đang xem → khoảng RFC3339 (giờ VN) mà `GET /me/events` nhận. */
export function personalEventRange(range: { from: string; to: string }): { start: string; end: string } {
  return { start: `${range.from}T00:00:00+07:00`, end: `${range.to}T23:59:59+07:00` };
}

const SEGMENT_SEPARATOR = "#";
/** Chặn việc kéo dài bất thường (nhập nhầm năm) không sinh hàng trăm khối trong khoảng đang xem. */
const MAX_SEGMENTS = 62;

/** Mã bản ghi gốc của một khối trên lịch (việc nhiều ngày có một khối mỗi ngày, mã khối ngày sau có hậu tố `#n`). */
export const personalEventIdOf = (scheduleEventId: string): string => scheduleEventId.split(SEGMENT_SEPARATOR)[0];

const dayStart = (wall: Date, offsetDays = 0) => new Date(wall.getFullYear(), wall.getMonth(), wall.getDate() + offsetDays);

/**
 * Một việc riêng → các khối trên lịch: một khối mỗi ngày (giờ VN) mà việc phủ qua. Lưới giờ chỉ vẽ trong một ngày nên việc
 * qua nửa đêm hoặc nhiều ngày được cắt thành khối 00:00–24:00 ở ngày giữa; mọi khối cùng tiêu đề và mở cùng một hộp sửa.
 */
export function personalEventToScheduleEvents(
  event: PersonalEvent,
  now: Date = new Date(),
  /** Khoảng ngày đang xem (YYYY-MM-DD, hai đầu gồm): chỉ vẽ ngày trong khoảng, và trần số khối đếm từ ngày đầu của khoảng. */
  visible?: { from: string; to: string }
): ScheduleEvent[] {
  const start = new Date(event.start_time);
  const rawEnd = new Date(event.end_time);
  const end = Number.isNaN(rawEnd.getTime()) || rawEnd <= start ? new Date(start.getTime() + 60 * 60 * 1000) : rawEnd;
  const startWall = toVnWallClock(start);
  const endWall = toVnWallClock(end);
  const base = {
    title: event.title,
    type: "hybrid" as const,
    status: (end < now ? "completed" : "upcoming") as ScheduleEvent["status"],
    description: event.description || undefined,
    location: event.location || undefined,
    kind: PERSONAL_EVENT_KIND,
    tag: "Việc riêng",
  };
  const segments: ScheduleEvent[] = [];
  for (let i = 0; segments.length < MAX_SEGMENTS; i++) {
    const day = dayStart(startWall, i);
    if (day > endWall || (i > 0 && day.getTime() === endWall.getTime())) break;
    const dayKey = format(day, "yyyy-MM-dd");
    // Ngày trước khoảng đang xem không vẽ và không tính vào trần (việc bắt đầu từ lâu vẫn hiện ở tuần này).
    if (visible && dayKey < visible.from) continue;
    if (visible && dayKey > visible.to) break;
    const segStart = i === 0 ? startWall : day;
    const nextMidnight = dayStart(startWall, i + 1);
    const segEnd = endWall < nextMidnight ? endWall : nextMidnight;
    segments.push({
      ...base,
      id: i === 0 ? event.id : `${event.id}${SEGMENT_SEPARATOR}${i}`,
      startTime: segStart.toISOString(),
      endTime: segEnd.toISOString(),
    });
  }
  return segments;
}

export interface PersonalEventFormValues {
  title: string;
  /** yyyy-MM-dd (giờ VN). */
  date: string;
  /** HH:mm */
  start: string;
  end: string;
  location: string;
  description: string;
  /** Số phút nhắc trước, "0" = không nhắc. */
  reminder: string;
}

/**
 * Ô mặc định khi thêm việc riêng từ nút: giờ tròn kế tiếp của hôm nay THEO GIỜ VIỆT NAM (`nowWall` = `toVnWallClock(now)`,
 * không phải đồng hồ trình duyệt). Từ 22:00 trở đi giờ kế tiếp là 23:00 không còn chỗ cho một giờ trong ngày nên mở ở
 * 08:00 sáng mai.
 */
export function nextPersonalEventSlot(nowWall: Date): { date: Date; hour: number } {
  const next = nowWall.getHours() + 1;
  if (next >= 23) return { date: new Date(nowWall.getFullYear(), nowWall.getMonth(), nowWall.getDate() + 1), hour: 8 };
  return { date: nowWall, hour: next };
}

/** `endTime` (HH:mm): giờ kết thúc của khoảng người dùng kéo chọn trên lịch; vắng = một giờ sau giờ bắt đầu. */
export const emptyPersonalEventForm = (date: Date, hour: number, endTime?: string): PersonalEventFormValues => ({
  title: "",
  date: format(date, "yyyy-MM-dd"),
  start: `${String(hour).padStart(2, "0")}:00`,
  // Chọn ô 23:00 trên lưới: không có 24:00 nên kết thúc 23:59, không để bắt đầu = kết thúc.
  end: endTime ?? (hour >= 23 ? "23:59" : `${String(hour + 1).padStart(2, "0")}:00`),
  location: "",
  description: "",
  reminder: "15",
});

/** Việc nhiều ngày hoặc cả ngày: form chỉ sửa chữ, giữ nguyên giờ đã lưu. */
export function hasLockedTimes(event: PersonalEvent): boolean {
  if (event.is_all_day) return true;
  const start = toVnWallClock(new Date(event.start_time));
  const end = toVnWallClock(new Date(event.end_time));
  return format(start, "yyyy-MM-dd") !== format(end, "yyyy-MM-dd");
}

export function personalEventToForm(event: PersonalEvent): PersonalEventFormValues {
  const start = toVnWallClock(new Date(event.start_time));
  const end = toVnWallClock(new Date(event.end_time));
  return {
    title: event.title,
    date: format(start, "yyyy-MM-dd"),
    start: format(start, "HH:mm"),
    end: format(end, "HH:mm"),
    location: event.location ?? "",
    description: event.description ?? "",
    reminder: String(event.reminder_minutes ?? 0),
  };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Lỗi nhập (tiếng Việt) hoặc null nếu hợp lệ. */
export function validatePersonalEventForm(values: PersonalEventFormValues, timesLocked: boolean): string | null {
  if (!values.title.trim()) return "Nhập tiêu đề.";
  if (timesLocked) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) return "Chọn ngày.";
  if (toMinutes(values.end) <= toMinutes(values.start)) return "Giờ kết thúc phải sau giờ bắt đầu.";
  return null;
}

function wallToIso(date: string, hhmm: string): string {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  return vnWallClockToIso(new Date(y, mo - 1, d, h, mi));
}

const text = (v: string) => v.trim();

/** Thêm mới: bỏ mô tả/địa điểm rỗng. */
export function personalEventCreateDto(values: PersonalEventFormValues): CreatePersonalEventDTO {
  return {
    title: text(values.title),
    start_time: wallToIso(values.date, values.start),
    end_time: wallToIso(values.date, values.end),
    is_all_day: false,
    reminder_minutes: Number(values.reminder) || 0,
    ...(text(values.description) ? { description: text(values.description) } : {}),
    ...(text(values.location) ? { location: text(values.location) } : {}),
  };
}

/**
 * Sửa: mô tả/địa điểm rỗng vẫn gửi ("" = xoá). Giờ chỉ gửi khi form được sửa giờ (`timesLocked` = false), để việc cả
 * ngày / nhiều ngày giữ nguyên giờ đã lưu.
 */
export function personalEventUpdateDto(values: PersonalEventFormValues, timesLocked: boolean): Partial<CreatePersonalEventDTO> {
  return {
    title: text(values.title),
    description: text(values.description),
    location: text(values.location),
    reminder_minutes: Number(values.reminder) || 0,
    ...(timesLocked
      ? {}
      : {
          start_time: wallToIso(values.date, values.start),
          end_time: wallToIso(values.date, values.end),
          is_all_day: false,
        }),
  };
}
