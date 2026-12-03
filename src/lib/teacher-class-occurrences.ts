import { addDays, format } from "date-fns";
import type { TimetableEntry, TimetableOccurrence } from "@/types/class-schedule";
import { formatClockTime } from "@/lib/schedule-time";
import type { ClassSessionRoom } from "@/lib/class-session-room";
import { timetableEntriesToEvents } from "@/lib/teacher-schedule-events";

/** Số ngày danh sách lớp nhìn tới để tìm "buổi tới" (một request `/me/timetable` cho cả trang). */
export const CLASS_LOOKAHEAD_DAYS = 14;

/** Một buổi cụ thể của lớp (đã trải lịch lặp tuần, bỏ ngày có buổi riêng hoặc đã huỷ). */
export interface ClassOccurrence {
  id: string;
  classId: string;
  className: string;
  start: Date;
  end: Date;
  room?: string;
  /** Ghi chú của buổi học cụ thể (mô tả, địa điểm của buổi lẻ/buổi bù). */
  notes?: string;
  /** Phòng live của buổi (có ở buổi lớp cụ thể khi backend đã tạo phòng). */
  liveRoom?: ClassSessionRoom;
}

/** Khoảng YYYY-MM-DD từ hôm nay tới hôm nay + `days` (gồm cả hai đầu), theo giờ máy người xem. */
export function lookaheadRange(now: Date, days = CLASS_LOOKAHEAD_DAYS): { from: string; to: string } {
  return { from: format(now, "yyyy-MM-dd"), to: format(addDays(now, days), "yyyy-MM-dd") };
}

/**
 * Buổi của từng lớp trong `range`, sắp theo giờ bắt đầu. Dùng lại `timetableEntriesToEvents` (cùng luật trải lịch lặp,
 * bỏ ngày đã huỷ hoặc đã có buổi riêng như lịch giảng dạy) theo từng lớp; buổi đã hoàn thành bị bỏ.
 */
export function buildClassOccurrences(
  entries: TimetableEntry[],
  cancelled: TimetableOccurrence[],
  range: { from: string; to: string },
): Map<string, ClassOccurrence[]> {
  const byClass = new Map<string, TimetableEntry[]>();
  for (const e of entries) {
    if (!e.class_id) continue;
    byClass.set(e.class_id, [...(byClass.get(e.class_id) ?? []), e]);
  }
  const out = new Map<string, ClassOccurrence[]>();
  for (const [classId, list] of byClass) {
    const className = list.find((e) => e.class_name)?.class_name ?? "";
    const occurrences = timetableEntriesToEvents(list, { range, cancelled })
      .filter((ev) => ev.status !== "completed")
      .map((ev) => ({
        id: ev.id,
        classId,
        className,
        start: new Date(ev.startTime),
        end: new Date(ev.endTime),
        room: ev.location,
        notes: ev.description,
        liveRoom: ev.room,
      }))
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    if (occurrences.length > 0) out.set(classId, occurrences);
  }
  return out;
}

/** Buổi tới gần nhất: buổi đang diễn ra hoặc chưa bắt đầu. */
export function nextOccurrence(list: ClassOccurrence[] | undefined, now: Date): ClassOccurrence | undefined {
  return list?.find((o) => o.end.getTime() > now.getTime());
}

/** Mọi buổi của ngày hôm nay (chưa kết thúc lẫn đã qua), sắp theo giờ. */
export function occurrencesOn(byClass: Map<string, ClassOccurrence[]>, day: Date): ClassOccurrence[] {
  const key = format(day, "yyyy-MM-dd");
  return [...byClass.values()]
    .flat()
    .filter((o) => format(o.start, "yyyy-MM-dd") === key)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

const DAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
/** Thứ 2 đứng đầu, Chủ nhật cuối (0 = Chủ nhật theo backend). */
const dayOrder = (dow: number) => (dow === 0 ? 7 : dow);

/**
 * Lịch tuần rút gọn của từng lớp từ các mục lịch lặp còn hiệu lực, vd. "T2, T4, T6 · 19:00–21:00". Nhiều khung giờ
 * thì nối bằng "; ". Lớp không có lịch lặp thì không có mục.
 */
export function weeklySummaries(entries: TimetableEntry[], today: string): Map<string, string> {
  const slots = new Map<string, Map<string, Set<number>>>();
  for (const e of entries) {
    if (!e.schedule_id || e.session_id || !e.class_id) continue;
    if (e.effective_until && e.effective_until.slice(0, 10) < today) continue;
    const time = `${formatClockTime(e.start_time)}–${formatClockTime(e.end_time)}`;
    const byTime = slots.get(e.class_id) ?? new Map<string, Set<number>>();
    byTime.set(time, (byTime.get(time) ?? new Set<number>()).add(e.day_of_week));
    slots.set(e.class_id, byTime);
  }
  const out = new Map<string, string>();
  for (const [classId, byTime] of slots) {
    // Khung giờ có ngày sớm nhất trong tuần đứng trước, cùng ngày thì giờ sớm trước.
    const parts = [...byTime.entries()]
      .map(([time, days]) => ({ time, days: [...days].sort((x, y) => dayOrder(x) - dayOrder(y)) }))
      .sort((a, b) => dayOrder(a.days[0]) - dayOrder(b.days[0]) || a.time.localeCompare(b.time))
      .map(({ time, days }) => `${days.map((d) => DAY_LABELS[d] ?? "").join(", ")} · ${time}`);
    out.set(classId, parts.join("; "));
  }
  return out;
}
