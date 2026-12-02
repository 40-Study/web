import { addDays, format } from "date-fns";

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** "Hôm nay" / "Ngày mai" / "T5 03/12" cho một buổi, so với `now` (giờ máy người xem). */
export function relativeDayLabel(day: Date, now: Date): string {
  const key = format(day, "yyyy-MM-dd");
  if (key === format(now, "yyyy-MM-dd")) return "Hôm nay";
  if (key === format(addDays(now, 1), "yyyy-MM-dd")) return "Ngày mai";
  return `${WEEKDAY[day.getDay()]} ${format(day, "dd/MM")}`;
}

/** "19:00–21:00". */
export function timeRangeLabel(start: Date, end: Date): string {
  return `${format(start, "HH:mm")}–${format(end, "HH:mm")}`;
}
