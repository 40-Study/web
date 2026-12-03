/**
 * Nhãn "bao giờ bắt đầu" của buổi live cho học viên: trong 24 giờ tới đếm ngược ("Bắt đầu sau 6 giờ 20 phút"), xa hơn
 * ghi mốc ("Bắt đầu T6 04/12 20:30"). Mọi mốc theo giờ Việt Nam; hàm thuần nhận `now` để test ghim được đồng hồ.
 */

import { format, isSameDay } from "date-fns";
import { ROOM_JOIN_AFTER_MS, ROOM_JOIN_BEFORE_MS, type ClassSessionRoom } from "@/lib/class-session-room";
import { toVnWallClock } from "@/lib/teacher-schedule-events";
import type { LiveSession } from "@/services/live-session.service";

const TIME_ZONE = "Asia/Ho_Chi_Minh";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEKDAYS: Record<string, string> = { Mon: "T2", Tue: "T3", Wed: "T4", Thu: "T5", Fri: "T6", Sat: "T7", Sun: "CN" };

const parse = (iso?: string | null): Date | null => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const ymd = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TIME_ZONE });
const dayIndex = (d: Date) => {
  const [y, m, day] = ymd(d).split("-").map(Number);
  return Date.UTC(y, m - 1, day) / DAY;
};
const clock = (d: Date) => d.toLocaleTimeString("vi-VN", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false });

/** "T6 04/12". */
export function weekdayDayMonth(d: Date): string {
  const weekday = WEEKDAYS[d.toLocaleDateString("en-US", { timeZone: TIME_ZONE, weekday: "short" })] ?? "";
  const [, m, day] = ymd(d).split("-");
  return `${weekday} ${day}/${m}`;
}

/** "6 giờ 20 phút", "45 phút", "2 giờ" (không còn phút lẻ), "dưới 1 phút". */
export function formatStartsIn(ms: number): string {
  const minutes = Math.floor(ms / MINUTE);
  if (minutes < 1) return "dưới 1 phút";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} phút`;
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
}

/**
 * Lối vào phòng live của một buổi, MỘT quy tắc cho mọi nơi (lịch, hộp chi tiết, khối "Hôm nay", thẻ buổi live), khớp
 * với điều backend cho phép (`checkJoinable`): buổi `live` luôn vào được; buổi `scheduled` vào được từ 15 phút trước giờ
 * bắt đầu (cùng lúc phòng tự mở) tới 15 phút sau giờ kết thúc (nếu biết); buổi đã kết thúc/huỷ thì không.
 * - `join`: hiện "Vào phòng"; `waitingForHost` = phòng chưa chạy (giáo viên chưa bắt đầu), kèm dòng "Chờ giáo viên bắt đầu".
 * - `opens-at`: chưa tới cửa sổ, hiện "Phòng mở lúc HH:mm" thay cho nút (không bao giờ hiện nút chỉ để báo lỗi).
 * - `none`: không có lối vào (đã xong, đã huỷ, quá giờ mà chưa mở, hoặc buổi lớp đã tới giờ mà chưa có phòng).
 */
export type LiveRoomEntry =
  | { kind: "join"; waitingForHost: boolean }
  | { kind: "opens-at"; opensAt: Date }
  | { kind: "none" };

export interface LiveRoomTiming {
  /** Trạng thái phiên live; vắng = buổi lớp chưa có phòng (backend gắn phòng ở T-15). */
  status?: string;
  start: Date | null;
  end?: Date | null;
}

/**
 * `start`, `end` và `now` phải cùng một hệ giờ (cùng "giờ tường" VN, hoặc cùng thời điểm thật): nhãn giờ đọc trường
 * local của `opensAt`, nên nơi dùng thời điểm thật đi qua `liveSessionRoomEntry`.
 */
export function liveRoomEntry({ status, start, end }: LiveRoomTiming, now: Date): LiveRoomEntry {
  if (status === "live") return { kind: "join", waitingForHost: false };
  if (status === "ended" || status === "cancelled" || !start) return { kind: "none" };
  const t = now.getTime();
  const opensAt = start.getTime() - ROOM_JOIN_BEFORE_MS;
  if (t < opensAt) return { kind: "opens-at", opensAt: new Date(opensAt) };
  if (end && t > end.getTime() + ROOM_JOIN_AFTER_MS) return { kind: "none" };
  return status === "scheduled" ? { kind: "join", waitingForHost: true } : { kind: "none" };
}

/** `liveRoomEntry` cho một phiên live (giờ ISO thật), quy về giờ tường VN để nhãn "Phòng mở lúc" đúng giờ Việt Nam. */
export function liveSessionRoomEntry(
  session: Pick<LiveSession, "status" | "scheduled_at"> & { scheduled_end_at?: string | null },
  now: Date,
): LiveRoomEntry {
  const start = parse(session.scheduled_at);
  const end = parse(session.scheduled_end_at);
  return liveRoomEntry(
    { status: session.status, start: start && toVnWallClock(start), end: end && toVnWallClock(end) },
    toVnWallClock(now),
  );
}

/** `liveRoomEntry` cho buổi lớp (giờ tường VN): có phòng mà backend cũ không gửi trạng thái thì coi như `scheduled`. */
export function classRoomEntry(room: ClassSessionRoom | undefined, start: Date, end: Date, now: Date): LiveRoomEntry {
  return liveRoomEntry({ status: room ? (room.status ?? "scheduled") : undefined, start, end }, now);
}

/** Dòng trạng thái kèm lối vào: "Phòng mở lúc 12:25" (thêm ngày khi không phải hôm nay), "Chờ giáo viên bắt đầu". */
export function liveRoomEntryNote(entry: LiveRoomEntry, now: Date): string | null {
  if (entry.kind === "join") return entry.waitingForHost ? "Chờ giáo viên bắt đầu" : null;
  if (entry.kind === "none") return null;
  const time = format(entry.opensAt, "HH:mm");
  return isSameDay(entry.opensAt, now) ? `Phòng mở lúc ${time}` : `Phòng mở lúc ${time} ${format(entry.opensAt, "dd/MM")}`;
}

/** Có nút "Vào phòng" không (xem `liveRoomEntry`). */
export function canJoinNow(
  session: Pick<LiveSession, "status" | "scheduled_at"> & { scheduled_end_at?: string | null },
  now: Date,
): boolean {
  return liveSessionRoomEntry(session, now).kind === "join";
}

/** Nhãn thời điểm bắt đầu của buổi `scheduled`; buổi đang live hoặc đã xong trả `null` (nơi dùng có nhãn trạng thái riêng). */
export function liveStartLabel(session: Pick<LiveSession, "status" | "scheduled_at">, now: Date): string | null {
  if (session.status !== "scheduled") return null;
  const start = parse(session.scheduled_at);
  if (!start) return "Chưa có giờ bắt đầu";
  const diff = start.getTime() - now.getTime();
  if (diff <= 0) return "Đã đến giờ · chờ giảng viên bắt đầu";
  if (diff <= DAY) return `Bắt đầu sau ${formatStartsIn(diff)}`;
  return `Bắt đầu ${weekdayDayMonth(start)} ${clock(start)}`;
}

/** Câu cho màn "chưa vào được phòng": "Buổi học bắt đầu lúc 22:00 hôm nay." / "… ngày mai." / "… T6 04/12." */
export function startTimeSentence(scheduledAt: string | null | undefined, now: Date): string | null {
  const start = parse(scheduledAt);
  if (!start) return null;
  const days = dayIndex(start) - dayIndex(now);
  const when = days === 0 ? "hôm nay" : days === 1 ? "ngày mai" : weekdayDayMonth(start);
  return `Buổi học bắt đầu lúc ${clock(start)} ${when}.`;
}
