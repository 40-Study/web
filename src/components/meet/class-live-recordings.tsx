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
        .sort((a, b) => (b.ended_at ?? b.scheduled_at ?? "").localeCompare(a.ended_at ?? a.scheduled_at ?? "")),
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
              <p className="text-xs text-muted-foreground dark:text-gray-400">{formatVnDateTime(s.ended_at ?? s.scheduled_at)}</p>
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
