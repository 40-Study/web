import { useEffect, useRef, useState } from "react";
import { addDays, format, isSameDay, startOfDay } from "date-fns";
import { vi } from "date-fns/locale";
import { ChevronRight, MapPin } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { SCHEDULE_KIND_COLOR } from "./schedule-kind-colors";
import type { ScheduleEvent } from "./week-calendar-grid";

interface ScheduleAgendaListProps {
  events: ScheduleEvent[];
  /** Khoảng đang xem của lịch (`end` loại trừ), thường là một tuần. */
  start: Date;
  end: Date;
  /** Giờ VN dạng "giờ tường" để tô "Hôm nay". */
  now: Date;
  onEventClick?: (event: ScheduleEvent) => void;
  /** Dữ liệu khoảng này đang tải: khung chờ thay vì báo rỗng. */
  loading?: boolean;
  /** Đổi giá trị (vd. bấm "Hôm nay") thì cuộn lại tới mục hôm nay. */
  scrollTodaySignal?: number;
}

const timeLabel = (iso: string) => format(new Date(iso), "HH:mm");
const startMs = (e: ScheduleEvent) => new Date(e.startTime).getTime();

/**
 * Lịch dạng danh sách cho màn hình hẹp: các buổi trong khoảng đang xem, nhóm theo ngày, mỗi buổi một thẻ (giờ, tên,
 * phòng/nhãn) với nút "Chi tiết" ≥ 44px mở đúng hộp như bấm trên lưới. Không dùng plugin list của FullCalendar.
 * Trang cuộn bình thường (không có khung cuộn lồng). Khoảng chứa hôm nay thì danh sách mở từ hôm nay, các ngày đã qua
 * của khoảng gộp sau nút "Hiện N ngày đã qua"; bấm "Hôm nay" thì cuộn trang tới mục hôm nay.
 * Mục lịch lặp chưa trải theo ngày (`weekly`) bị bỏ: trang gọi luôn truyền sự kiện đã trải theo khoảng.
 */
export function ScheduleAgendaList({ events, start, end, now, onEventClick, loading = false, scrollTodaySignal = 0 }: ScheduleAgendaListProps) {
  const todayRef = useRef<HTMLElement | null>(null);
  const [showPast, setShowPast] = useState(false);
  const inRange = events
    .filter((e) => !e.weekly)
    .filter((e) => startMs(e) >= start.getTime() && startMs(e) < end.getTime())
    .sort((a, b) => startMs(a) - startMs(b));

  const days: { day: Date; items: ScheduleEvent[] }[] = [];
  for (let d = startOfDay(start); d < end; d = addDays(d, 1)) {
    const items = inRange.filter((e) => isSameDay(new Date(e.startTime), d));
    if (items.length > 0) days.push({ day: d, items });
  }
  // Khoảng chứa hôm nay: các ngày trước hôm nay (đã qua) ẩn tới khi bấm hiện. Khoảng khác thì hiện đủ.
  const containsToday = now.getTime() >= start.getTime() && now.getTime() < end.getTime();
  const pastDays = containsToday ? days.filter(({ day }) => day < startOfDay(now)) : [];
  const shownDays = showPast ? days : days.filter((d) => !pastDays.includes(d));
  // Đích của "Hôm nay": mục hôm nay, hoặc ngày gần nhất sau hôm nay khi hôm nay không có buổi.
  const anchorDay = days.find(({ day }) => day >= startOfDay(now))?.day;

  // Đổi khoảng thì gộp lại các ngày đã qua.
  const rangeKey = start.getTime();
  useEffect(() => setShowPast(false), [rangeKey]);

  // Bấm "Hôm nay" (tín hiệu đổi, không tính lần mở đầu): cuộn TRANG tới mục hôm nay. Nếu tuần đó còn đang tải thì giữ
  // yêu cầu tới khi mục hiện ra.
  const lastSignal = useRef(scrollTodaySignal);
  const pendingScroll = useRef(false);
  if (lastSignal.current !== scrollTodaySignal) {
    lastSignal.current = scrollTodaySignal;
    pendingScroll.current = true;
  }
  const anchorKey = anchorDay?.getTime();
  useEffect(() => {
    if (!pendingScroll.current || loading || !todayRef.current) return;
    pendingScroll.current = false;
    todayRef.current.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }, [scrollTodaySignal, loading, anchorKey]);

  if (loading) {
    return (
      <div className="space-y-2 p-3 sm:p-4" aria-busy="true" aria-label="Đang tải lịch">
        <Skeleton className="h-5 w-32" />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
      </div>
    );
  }
  if (days.length === 0 || (shownDays.length === 0 && pastDays.length === 0)) {
    return <p className="px-4 py-10 text-center text-sm text-muted-foreground">Không có buổi nào trong khoảng này.</p>;
  }

  return (
    <div className="space-y-5 p-3 sm:p-4" data-testid="schedule-agenda">
      {pastDays.length > 0 && !showPast && (
        <button
          type="button"
          onClick={() => setShowPast(true)}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-dashed text-sm font-medium text-muted-foreground hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Hiện {pastDays.length} ngày đã qua
        </button>
      )}
      {shownDays.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Từ hôm nay tới cuối khoảng này không còn buổi nào.</p>}
      {shownDays.map(({ day, items }) => {
        const today = isSameDay(day, now);
        const label = format(day, "EEEE, dd/MM", { locale: vi });
        return (
          <section key={day.toISOString()} aria-label={label} ref={anchorDay && isSameDay(day, anchorDay) ? todayRef : undefined} className="scroll-mt-20">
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
                  style={{ borderLeftColor: SCHEDULE_KIND_COLOR[e.kind ?? "livestream"] }}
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
