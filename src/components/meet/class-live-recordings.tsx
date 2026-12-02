"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Video } from "lucide-react";
import { RetryButton } from "@/components/common/retry-button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { useLiveSessions } from "@/hooks/queries/use-live-sessions";
import { liveRecordingsHref } from "@/lib/live-recordings-link";
import { formatVnDateTime } from "@/lib/vn-datetime";

/** Backend giới hạn page_size của GET /livestream; 100 buổi đã kết thúc gần nhất là đủ cho một lớp. */
const PAGE_SIZE = 100;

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
 * C3: các buổi live ĐÃ KẾT THÚC của một lớp, mỗi buổi có link xem lại bản ghi. GET /livestream không lọc theo lớp
 * (chỉ status/host_id/lesson_content_id) nên lọc `class_id` ở client trên danh sách người gọi được xem.
 */
export function ClassLiveRecordings({ classId }: { classId: string }) {
  const { data, isLoading, isError, refetch } = useLiveSessions({ status: "ended", page_size: PAGE_SIZE });
  const sessions = useMemo(
    () =>
      (data?.sessions ?? [])
        .filter((s) => s.class_id === classId)
        .sort((a, b) => {
          const ka = sortKey(a);
          const kb = sortKey(b);
          return ka === kb ? 0 : kb > ka ? 1 : -1;
        }),
    [data, classId]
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
              className="shrink-0 text-sm font-medium text-primary-600 hover:underline dark:text-primary-400"
            >
              Xem bản ghi
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
