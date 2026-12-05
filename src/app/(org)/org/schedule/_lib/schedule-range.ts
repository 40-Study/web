/**
 * Khoảng ngày của lịch tổng (GD1 W1d). Backend: `from`, `to` bắt buộc dạng YYYY-MM-DD, from ≤ to, tối đa 62 ngày (tính cả hai
 * đầu). Mọi phép tính làm trên ngày thuần (UTC) để không lệch múi giờ; "hôm nay" lấy theo giờ Việt Nam.
 */
import { vnToday } from "@/lib/class-session-paging";

export const SCHEDULE_MAX_DAYS = 62;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const toMs = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Năm nhỏ nhất nhận: ô ngày phát giá trị như "0002-12-07" khi đang gõ năm, bỏ qua tới khi gõ xong. */
const MIN_YEAR = 1900;

/** Ngày YYYY-MM-DD có thật (đọc ra rồi ghi lại vẫn y nguyên: "2026-02-31" bị loại) và năm từ 1900. */
export function isYmd(value: string | null | undefined): value is string {
  if (!value || !DATE_RE.test(value) || Number(value.slice(0, 4)) < MIN_YEAR) return false;
  const ms = toMs(value);
  return !Number.isNaN(ms) && fromMs(ms) === value;
}

export function addDays(ymd: string, days: number): string {
  return fromMs(toMs(ymd) + days * DAY_MS);
}

/** Số ngày của khoảng, tính cả hai đầu. */
export function spanDays(from: string, to: string): number {
  return Math.round((toMs(to) - toMs(from)) / DAY_MS) + 1;
}

/** Thứ Hai của tuần chứa ngày này. */
export function mondayOf(ymd: string): string {
  const dow = new Date(toMs(ymd)).getUTCDay(); // 0 = CN
  return addDays(ymd, dow === 0 ? -6 : 1 - dow);
}

export function currentWeek(now: Date): { from: string; to: string } {
  const from = mondayOf(vnToday(now));
  return { from, to: addDays(from, 6) };
}

export type RangeProblem = "order" | "too-long" | null;

export function rangeProblem(from: string, to: string): RangeProblem {
  if (from > to) return "order";
  if (spanDays(from, to) > SCHEDULE_MAX_DAYS) return "too-long";
  return null;
}

export const RANGE_PROBLEM_MESSAGE: Record<Exclude<RangeProblem, null>, string> = {
  order: "Từ ngày phải trước hoặc cùng ngày với Đến ngày.",
  "too-long": `Lịch tổng chỉ xem được tối đa ${SCHEDULE_MAX_DAYS} ngày mỗi lần. Hãy thu hẹp khoảng ngày.`,
};

/** Khoảng từ URL; thiếu hoặc sai định dạng thì về tuần hiện tại (giữ đầu còn hợp lệ). */
export function parseRange(fromParam: string | null, toParam: string | null, now: Date): { from: string; to: string } {
  const week = currentWeek(now);
  const from = isYmd(fromParam) ? fromParam : isYmd(toParam) ? mondayOf(toParam) : week.from;
  const to = isYmd(toParam) ? toParam : isYmd(fromParam) ? addDays(from, 6) : week.to;
  return { from, to };
}

/** Lùi / tiến đúng bằng độ dài khoảng đang xem (xem ngày thì sang ngày, xem tuần thì sang tuần). */
export function shiftRange(from: string, to: string, direction: 1 | -1): { from: string; to: string } {
  const span = spanDays(from, to);
  return { from: addDays(from, span * direction), to: addDays(to, span * direction) };
}

const WEEKDAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** "Thứ Hai, 07/12/2026" */
export function dayHeading(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  return `${WEEKDAY[new Date(toMs(ymd)).getUTCDay()]}, ${d}/${m}/${y}`;
}

/** "07/12" */
export function shortDay(ymd: string): string {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}
