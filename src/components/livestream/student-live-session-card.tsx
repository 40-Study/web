"use client";

import Link from "next/link";
import { Clock, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatLiveDate, formatLiveTimeRange, LIVE_STATUS_LABEL } from "@/lib/live-session-display";
import { liveSessionRoomEntry, liveStartLabel } from "@/lib/live-session-countdown";
import { LiveRoomEntryAction } from "@/components/livestream/live-room-entry-action";
import { liveRecordingsHref } from "@/lib/live-recordings-link";
import type { LiveSession } from "@/services/live-session.service";

/** `class_name` do backend gắn kèm khi có (G1); vắng thì ẩn dòng lớp, không bao giờ hiện id lớp. */
export type StudentLiveSession = LiveSession & { class_name?: string | null };

/**
 * Thẻ buổi live của học viên. `upcoming` (đang live + sắp diễn ra): tiêu đề, tên lớp, giờ, nhãn đếm ngược "Bắt đầu sau 6
 * giờ 20 phút" / "Bắt đầu T6 04/12 20:30", và nút "Vào phòng" theo quy tắc chung `liveRoomEntry` (đang live, hoặc buổi
 * đã tới cửa sổ 15 phút trước giờ bắt đầu của backend). `past`: một dòng gọn + "Xem bản ghi".
 */
export function StudentLiveSessionCard({
  session,
  now,
  variant,
}: {
  session: StudentLiveSession;
  now: Date;
  variant: "upcoming" | "past";
}) {
  const isLive = session.status === "live";
  const when = session.scheduled_at ?? session.started_at;
  const date = formatLiveDate(when);
  const time = formatLiveTimeRange(when, session.scheduled_end_at ?? session.ended_at);
  const className = session.class_name?.trim();
  const recordings = liveRecordingsHref(session);

  if (variant === "past") {
    return (
      <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{session.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[className, [date, time].filter(Boolean).join(" · ")].filter(Boolean).join(" · ")}
          </p>
        </div>
        {session.status === "cancelled" ? (
          <Badge variant="outline" className="whitespace-nowrap">{LIVE_STATUS_LABEL.cancelled}</Badge>
        ) : (
          recordings && (
            // C3: buổi đã kết thúc xem lại được bản ghi (trang đích tự báo khi buổi không có bản ghi).
            <Button asChild variant="outline" size="sm" className="max-sm:min-h-11">
              <Link href={recordings} prefetch={false}>Xem bản ghi</Link>
            </Button>
          )
        )}
      </li>
    );
  }

  const startLabel = liveStartLabel(session, now);
  const entry = liveSessionRoomEntry(session, now);
  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between",
        isLive ? "border-red-200 dark:border-red-500/30" : "border-border",
      )}
    >
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="truncate text-base font-semibold text-foreground">{session.title}</h2>
          {isLive && (
            <Badge className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-500/15 dark:text-red-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" aria-hidden="true" />
              {LIVE_STATUS_LABEL.live}
            </Badge>
          )}
        </div>
        {className && <p className="text-sm font-medium text-foreground/80">{className}</p>}
        {session.description && <p className="line-clamp-2 text-sm text-muted-foreground">{session.description}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {(date || time) && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden="true" />
              {[date, time].filter(Boolean).join(" · ")}
            </span>
          )}
          {session.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {session.location}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 sm:items-end">
        {startLabel && <span className="text-sm font-medium text-primary-700 dark:text-primary-300">{startLabel}</span>}
        {/* Nhãn đếm ngược ở trên đã nói giờ bắt đầu / đang chờ giảng viên, nên chỉ cần nút. */}
        <LiveRoomEntryAction
          entry={entry}
          href={`/rooms/${encodeURIComponent(session.id)}`}
          now={now}
          showNote={false}
          buttonClassName="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 sm:h-10"
        />
      </div>
    </li>
  );
}
