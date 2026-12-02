/**
 * Nhãn "bao giờ bắt đầu" của buổi live cho học viên: trong 24 giờ tới đếm ngược ("Bắt đầu sau 6 giờ 20 phút"), xa hơn
 * ghi mốc ("Bắt đầu T6 04/12 20:30"). Mọi mốc theo giờ Việt Nam; hàm thuần nhận `now` để test ghim được đồng hồ.
 */

import { ROOM_JOIN_BEFORE_MS } from "@/lib/class-session-room";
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

/** Backend cho người tham gia vào buổi `scheduled` từ T-15 (cùng mốc hiện "Vào phòng" ở lịch lớp; không giới hạn phía sau). */
const JOIN_WINDOW_MS = ROOM_JOIN_BEFORE_MS;

/** Có nút "Vào lớp" không: buổi đang live, hoặc buổi `scheduled` đã tới cửa sổ vào phòng (cả khi quá giờ mà chưa mở). */
export function canJoinNow(session: Pick<LiveSession, "status" | "scheduled_at">, now: Date): boolean {
  if (session.status === "live") return true;
  if (session.status !== "scheduled") return false;
  const start = parse(session.scheduled_at);
  return !!start && start.getTime() - now.getTime() <= JOIN_WINDOW_MS;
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
