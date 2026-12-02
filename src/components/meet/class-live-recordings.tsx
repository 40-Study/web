"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Video } from "lucide-react";
import { RetryButton } from "@/components/common/retry-button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { Button } from "@/components/ui/button";
import { liveSessionKeys } from "@/hooks/queries/use-live-sessions";
import { usePagedLiveSessions } from "@/hooks/queries/use-paged-live-sessions";
import { liveSessionService } from "@/services/live-session.service";
import { liveRecordingsHref } from "@/lib/live-recordings-link";
import { formatVnDateTime } from "@/lib/vn-datetime";

const PAGE_SIZE = 20;

type SessionTimes = { started_at?: string; scheduled_at?: string; ended_at?: string; scheduled_end_at?: string };

/** Giờ bắt đầu thật (buổi đã diễn ra), không có thì giờ dự kiến. */
const sessionStart = (s: SessionTimes) => s.started_at || s.scheduled_at;
/** Mới nhất trước theo giờ bắt đầu; thiếu giờ bắt đầu dùng giờ kết thúc; không có mốc nào thì xuống cuối. */
const sortKey = (s: SessionTimes) => {
  const ms = Date.parse(sessionStart(s) || s.ended_at || "");
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
};

/**
 * "Bắt đầu 19/10/2026 14:30 · Kết thúc 14:33". Trước đây chỉ in giờ KẾT THÚC không nhãn nên dễ đọc nhầm thành giờ học.
 * Kết thúc khác ngày bắt đầu thì in đủ ngày.
 */
export function sessionTimeLabel(s: SessionTimes): string {
  const endIso = s.ended_at || s.scheduled_end_at;
  const startIso = sessionStart(s);
  // Thiếu giờ bắt đầu: chỉ ghi giờ kết thúc thay vì "Bắt đầu —".
  if (!startIso) return endIso ? `Kết thúc ${formatVnDateTime(endIso)}` : "Chưa có giờ học";
  const start = formatVnDateTime(startIso);
  if (!endIso) return `Bắt đầu ${start}`;
  const end = formatVnDateTime(endIso);
  const sameDay = start.slice(0, 10) === end.slice(0, 10);
  return `Bắt đầu ${start} · Kết thúc ${sameDay ? end.slice(11) : end}`;
}

/**
 * C3: các buổi live ĐÃ KẾT THÚC của một lớp, mỗi buổi có link xem lại bản ghi. Lọc lớp ở backend (`class_id`) và tải theo
 * trang ("Tải thêm buổi"): trước đây tải 100 buổi đã kết thúc của MỌI lớp rồi lọc ở web, GV nhiều lớp mất buổi cũ.
 * Vẫn lọc lại `class_id` ở client phòng backend cũ bỏ qua tham số.
 */
export function ClassLiveRecordings({ classId }: { classId: string }) {
  const { data, sessions: loaded, total, isLoading, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    usePagedLiveSessions(
      [...liveSessionKeys.lists(), "class", classId, "ended"],
      (page, pageSize) => liveSessionService.list({ status: "ended", class_id: classId, page, page_size: pageSize }),
      PAGE_SIZE,
      !!classId
    );
  const sessions = useMemo(
    () =>
      loaded
        .filter((s) => s.class_id === classId)
        .sort((a, b) => {
          const ka = sortKey(a);
          const kb = sortKey(b);
          return ka === kb ? 0 : kb > ka ? 1 : -1;
        }),
    [loaded, classId]
  );

  if (isLoading) return null;
  if (isError && !data) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        Không tải được danh sách buổi live đã kết thúc.{" "}
        <RetryButton asLink onRetry={() => refetch()} className="font-medium underline disabled:opacity-60" />
      </p>
    );
  }
  if (sessions.length === 0) return null;

  return (
    <section aria-label="Bản ghi buổi live" className="rounded-xl border border-border p-4 dark:border-gray-700">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground dark:text-gray-100">
        <Video className="h-4 w-4 text-primary-600" aria-hidden="true" />
        Bản ghi buổi live
      </h2>
      {isError && <StaleDataNotice resourceLabel="buổi live" onRetry={() => refetch()} className="mb-3" />}
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {sessions.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground dark:text-gray-100">{s.title}</p>
              <p className="text-xs text-muted-foreground dark:text-gray-400">{sessionTimeLabel(s)}</p>
            </div>
            <Link
              href={liveRecordingsHref(s) as string}
              prefetch={false}
              // Link chữ nhỏ: vùng chạm 44px ở mobile, ≥ 32px từ sm.
              className="inline-flex min-h-[44px] shrink-0 items-center text-sm font-medium text-primary-600 hover:underline dark:text-primary-400 sm:min-h-8"
            >
              Xem bản ghi
            </Link>
          </li>
        ))}
      </ul>
      {(hasNextPage || total > PAGE_SIZE) && (
        <div className="mt-3 flex flex-col items-center gap-2 text-xs text-muted-foreground">
          <p data-testid="class-recordings-loaded-count">
            Đang hiện {sessions.length}/{Math.max(total, sessions.length)} buổi
          </p>
          {hasNextPage && (
            <Button variant="outline" size="sm" onClick={() => void fetchNextPage()} isLoading={isFetchingNextPage}>
              Tải thêm buổi
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
