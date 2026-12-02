import { addDays, format, isSameDay, startOfDay } from "date-fns";
import { vi } from "date-fns/locale";
import { ChevronRight, MapPin } from "lucide-react";
import type { ScheduleEvent } from "./week-calendar-grid";

/** Màu viền trái theo loại, khớp chú thích ở cột trái của lịch. */
const KIND_COLOR: Record<string, string> = { livestream: "#2563eb", "class-schedule": "#0d9488", "class-session": "#7c3aed" };

interface ScheduleAgendaListProps {
  events: ScheduleEvent[];
  /** Khoảng đang xem của lịch (`end` loại trừ), thường là một tuần. */
  start: Date;
  end: Date;
  /** Giờ VN dạng "giờ tường" để tô "Hôm nay". */
  now: Date;
  onEventClick?: (event: ScheduleEvent) => void;
}

const timeLabel = (iso: string) => format(new Date(iso), "HH:mm");

/**
 * Lịch dạng danh sách cho màn hình hẹp: các buổi trong khoảng đang xem, nhóm theo ngày, mỗi buổi một thẻ (giờ, tên,
 * phòng/nhãn) với nút "Chi tiết" ≥ 44px mở đúng hộp như bấm trên lưới. Không dùng plugin list của FullCalendar.
 * Mục lịch lặp chưa trải theo ngày (`weekly`) bị bỏ: trang gọi luôn truyền sự kiện đã trải theo khoảng.
 */
export function ScheduleAgendaList({ events, start, end, now, onEventClick }: ScheduleAgendaListProps) {
  const inRange = events
    .filter((e) => !e.weekly)
    .filter((e) => {
      const t = new Date(e.startTime).getTime();
      return t >= start.getTime() && t < end.getTime();
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const days: { day: Date; items: ScheduleEvent[] }[] = [];
  for (let d = startOfDay(start); d < end; d = addDays(d, 1)) {
    const items = inRange.filter((e) => isSameDay(new Date(e.startTime), d));
    if (items.length > 0) days.push({ day: d, items });
  }

  if (days.length === 0) {
    return <p className="px-4 py-10 text-center text-sm text-muted-foreground">Không có buổi nào trong khoảng này.</p>;
  }

  return (
    <div className="space-y-5 p-3 sm:p-4" data-testid="schedule-agenda">
      {days.map(({ day, items }) => {
        const today = isSameDay(day, now);
        const label = format(day, "EEEE, dd/MM", { locale: vi });
        return (
          <section key={day.toISOString()} aria-label={label}>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold capitalize text-foreground">
              {label}
              {today && (
                <span className="rounded-full bg-primary-600 px-2 py-0.5 text-[11px] font-medium normal-case text-white">Hôm nay</span>
              )}
            </h3>
            <ul className="space-y-2">
              {items.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center gap-3 rounded-xl border border-l-4 bg-card p-3"
                  style={{ borderLeftColor: KIND_COLOR[e.kind ?? "livestream"] }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium tabular-nums text-foreground">
                      {timeLabel(e.startTime)}–{timeLabel(e.endTime)}
                      {e.status === "ongoing" && <span className="ml-2 text-xs font-semibold text-red-600 dark:text-red-400">Đang diễn ra</span>}
                    </p>
                    <p className="line-clamp-2 break-words text-sm text-foreground">{e.title}</p>
                    {(e.location || e.tag) && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                        {e.location && <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />}
                        {[e.location, e.tag].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  {onEventClick && (
                    <button
                      type="button"
                      onClick={() => onEventClick(e)}
                      aria-label={`Chi tiết: ${e.title}, ${timeLabel(e.startTime)}`}
                      className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-lg border px-3 text-sm font-medium text-foreground hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      Chi tiết <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
