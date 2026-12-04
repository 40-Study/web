/**
 * Giờ trong thẻ AI là ISO-8601 kèm múi giờ Asia/Saigon (+07:00). Ngày và giờ lấy thẳng từ chuỗi (không qua `Date` của
 * trình duyệt) nên máy người dùng ở múi giờ nào cũng hiện và gửi đúng giờ AI đề xuất.
 */
const ISO = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

export interface WallClock {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  offset: string; // "+07:00" hoặc ""
}

export function wallClock(iso: unknown): WallClock | null {
  if (typeof iso !== "string") return null;
  const m = ISO.exec(iso.trim());
  if (!m) return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, offset: m[6] ?? "" };
}

const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

export function dateLabel(date: string): string {
  const [y, mo, d] = date.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  return `${weekday}, ${String(d).padStart(2, "0")}/${String(mo).padStart(2, "0")}/${y}`;
}

/** "Thứ hai, 08/12/2026 · 18:00–20:00" (cùng ngày) hoặc có ngày kết thúc khi khác ngày. Không có giờ hợp lệ: chuỗi rỗng. */
export function describeRange(startIso: unknown, endIso?: unknown): string {
  const start = wallClock(startIso);
  if (!start) return "";
  const end = wallClock(endIso);
  if (!end) return `${dateLabel(start.date)} · ${start.time}`;
  if (end.date === start.date) return `${dateLabel(start.date)} · ${start.time}–${end.time}`;
  return `${dateLabel(start.date)} ${start.time} → ${dateLabel(end.date)} ${end.time}`;
}

/** Thêm `hours` giờ vào giờ treo tường, giữ nguyên múi giờ của chuỗi gốc. */
export function addHours(iso: string, hours: number): string | null {
  const w = wallClock(iso);
  if (!w) return null;
  const [y, mo, d] = w.date.split("-").map(Number);
  const [h, mi] = w.time.split(":").map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d, h + hours, mi));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}T${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:00${w.offset}`;
}

/** Ngày dạng RFC3339 đầy đủ cho API nhận ISO (lịch cá nhân, hạn nộp). Thiếu múi giờ thì coi là Asia/Saigon. */
export function toRfc3339(iso: string): string | null {
  const w = wallClock(iso);
  if (!w) return null;
  return `${w.date}T${w.time}:00${w.offset || "+07:00"}`;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^\d{2}:\d{2}$/;

/** Buổi học theo trường Go trả về (date + start_time/end_time dạng HH:MM): "Thứ ba, 15/12/2026 · 19:00–21:00". */
export function describeSlot(date: unknown, start: unknown, end?: unknown): string {
  if (typeof date !== "string" || !DATE_ONLY.test(date)) return "";
  const times = typeof start === "string" && HHMM.test(start) ? (typeof end === "string" && HHMM.test(end) ? `${start}–${end}` : start) : "";
  return times ? `${dateLabel(date)} · ${times}` : dateLabel(date);
}
