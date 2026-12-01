"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Clock, MapPin, Radio, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { QueryState } from "@/components/common/query-state";
import { liveSessionKeys } from "@/hooks/queries/use-live-sessions";
import { usePagedLiveSessions } from "@/hooks/queries/use-paged-live-sessions";
import { liveSessionService } from "@/services/live-session.service";
import { Button } from "@/components/ui/button";
import {
  formatLiveDate,
  formatLiveTimeRange,
  groupLiveSessions,
  LIVE_STATUS_LABEL,
} from "@/lib/live-session-display";
import { liveRecordingsHref } from "@/lib/live-recordings-link";
import type { LiveSession } from "@/services/live-session.service";
import { StaleDataNotice } from "@/components/common/stale-data-notice";

/**
 * A-08 (QA hồi quy 03/10): học viên trước đây không có đường nào vào danh sách buổi livestream — menu
 * không có mục này, /schedule chỉ vẽ thời khoá biểu tuần. Backend `GET /livestream` tự lọc theo người
 * gọi (host, giảng viên lớp, học viên đã ghi danh lớp), nên trang này chỉ hiện buổi học viên được xem.
 * Tải theo trang và có nút "Tải thêm": trước đây chỉ lấy 50 buổi đầu, buổi cũ hơn không xem lại được.
 */
const PAGE_SIZE = 50;

function SessionCard({ session }: { session: LiveSession }) {
  const isLive = session.status === "live";
  const date = formatLiveDate(session.scheduled_at ?? session.started_at);
  const time = formatLiveTimeRange(session.scheduled_at ?? session.started_at, session.scheduled_end_at ?? session.ended_at);

  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between",
        isLive ? "border-red-200 dark:border-red-500/30" : "border-border"
      )}
    >
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-base font-semibold text-foreground">{session.title}</h3>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
              isLive && "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
              session.status === "scheduled" && "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
              (session.status === "ended" || session.status === "cancelled") && "bg-muted text-muted-foreground"
            )}
          >
            {isLive && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" aria-hidden="true" />}
            {LIVE_STATUS_LABEL[session.status]}
          </span>
        </div>
        {session.description && <p className="line-clamp-2 text-sm text-muted-foreground">{session.description}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {(date || time) && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              {[date, time].filter(Boolean).join(" · ")}
            </span>
          )}
          {session.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              {session.location}
            </span>
          )}
        </div>
      </div>

      {isLive ? (
        <Link
          href={`/rooms/${session.id}`}
          prefetch={false}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700"
        >
          <Video className="h-4 w-4" aria-hidden="true" />
          Vào lớp
        </Link>
      ) : session.status === "scheduled" ? (
        <span className="shrink-0 text-sm text-muted-foreground">Chưa bắt đầu</span>
      ) : liveRecordingsHref(session) ? (
        // C3: buổi đã kết thúc xem lại được bản ghi (trang đích tự báo khi buổi không có bản ghi).
        <Link
          href={liveRecordingsHref(session) as string}
          prefetch={false}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-foreground/85 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          Xem bản ghi
        </Link>
      ) : null}
    </li>
  );
}

function Section({ title, sessions }: { title: string; sessions: LiveSession[] }) {
  if (sessions.length === 0) return null;
  return (
    <section className="space-y-3" aria-label={title}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {title} ({sessions.length})
      </h2>
      <ul className="space-y-3">
        {sessions.map((s) => (
          <SessionCard key={s.id} session={s} />
        ))}
      </ul>
    </section>
  );
}

export default function StudentLivestreamPage() {
  const { data, sessions, total, isLoading, isError: queryFailed, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    usePagedLiveSessions(
      liveSessionKeys.lists(),
      (page, pageSize) => liveSessionService.list({ page, page_size: pageSize }),
      PAGE_SIZE
    );
  // Chỉ coi là lỗi khi chưa có dữ liệu (refetch nền hỏng mà còn cache thì giữ danh sách đang xem).
  const isError = queryFailed && !data;
  const groups = useMemo(() => groupLiveSessions(sessions), [sessions]);
  const isEmpty = groups.live.length + groups.upcoming.length + groups.past.length === 0;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-foreground">
          <Radio className="h-6 w-6 text-red-500" aria-hidden="true" />
          Livestream
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Các buổi học trực tiếp của những lớp bạn đang tham gia.</p>
      </header>

      {/* Q10 #148 H1: refetch nền lỗi mà còn danh sách cache thì giữ danh sách + báo "Thử lại". */}
      {queryFailed && data !== undefined && <StaleDataNotice resourceLabel="danh sách buổi học" onRetry={() => refetch()} />}

      {isLoading ? (
        <div className="rounded-lg border border-border p-8 text-center text-sm text-muted-foreground">Đang tải…</div>
      ) : isError ? (
        // Q9-STU-02: cùng khuôn QueryState + "Thử lại" như các trang khác.
        <QueryState isError error={error} onRetry={() => refetch()}>
          {null}
        </QueryState>
      ) : isEmpty ? (
        <div className="rounded-lg border border-dashed border-input p-8 text-center text-sm text-muted-foreground">
          Chưa có buổi học trực tiếp nào cho các lớp của bạn.
        </div>
      ) : (
        <div className="space-y-8">
          <Section title="Đang diễn ra" sessions={groups.live} />
          <Section title="Sắp diễn ra" sessions={groups.upcoming} />
          <Section title="Đã kết thúc" sessions={groups.past} />
          {/* Số trong tiêu đề mục chỉ là số buổi ĐÃ TẢI; dòng này nói rõ còn bao nhiêu buổi chưa tải. */}
          <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
            <p data-testid="livestream-loaded-count">
              Đang hiện {sessions.length}/{Math.max(total, sessions.length)} buổi
            </p>
            {hasNextPage && (
              <Button variant="outline" onClick={() => void fetchNextPage()} isLoading={isFetchingNextPage}>
                Tải thêm buổi cũ hơn
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
