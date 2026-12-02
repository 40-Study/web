"use client";

import { useId, useRef, useState } from "react";
import { ApiError } from "@/lib/errors";
import type { UseQueryResult } from "@tanstack/react-query";
import { RetryButton } from "@/components/common/retry-button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { cn } from "@/lib/utils";
import type { LivestreamRecording, RecordingStatus } from "@/services/livestream-recording.service";

const STATUS_LABEL: Record<RecordingStatus, string> = {
  active: "Đang ghi",
  completed: "Đã lưu",
  failed: "Lỗi",
};

const STATUS_CLASS: Record<RecordingStatus, string> = {
  active: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  failed: "bg-muted text-muted-foreground dark:bg-white/10 dark:text-gray-300",
};

/** "1 giờ 05 phút" / "12 phút 30 giây"; null khi backend chưa có thời lượng. */
export function formatRecordingDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} giờ ${String(m).padStart(2, "0")} phút`;
  if (m > 0) return `${m} phút ${String(s).padStart(2, "0")} giây`;
  return `${s} giây`;
}

/** Đoạn ghi bắt đầu sớm hơn đứng trước; thiếu giờ bắt đầu thì xuống cuối, giữ thứ tự gốc khi bằng nhau. */
export function sortRecordingsChronologically<T extends { started_at?: string | null }>(recordings: readonly T[]): T[] {
  const at = (r: T) => {
    const ms = r.started_at ? Date.parse(r.started_at) : Number.NaN;
    return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
  };
  return [...recordings].sort((a, b) => {
    const d = at(a) - at(b);
    return Number.isNaN(d) ? 0 : d; // cả hai thiếu giờ: Infinity - Infinity
  });
}

/**
 * Danh sách bản ghi xem lại của một phiên live (GET /livestream/:id/recordings). `playback_url` là presigned MinIO hạn
 * 1 giờ: video báo lỗi tải (thường do URL hết hạn) thì tải lại danh sách để lấy URL mới thay vì để player chết. Chỉ tự
 * thử lại MỘT lần cho mỗi bản ghi: MinIO sập thì URL mới cũng lỗi, tự refetch mãi thành vòng lặp; lần sau báo lỗi và
 * để người xem bấm thử lại.
 */
export function RecordingList({
  query,
  className,
  forbiddenMessage,
}: {
  query: Pick<UseQueryResult<LivestreamRecording[]>, "data" | "isLoading" | "isError" | "error" | "refetch">;
  className?: string;
  /** Câu báo khi backend từ chối (403). Lỗi quyền thì "Thử lại" vô ích nên không hiện nút. */
  forbiddenMessage?: string;
}) {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set());
  const autoRetried = useRef(new Set<string>());
  const baseId = useId();

  const onVideoError = (id: string) => {
    if (!autoRetried.current.has(id)) {
      autoRetried.current.add(id);
      void query.refetch();
      return;
    }
    setFailedIds((prev) => new Set(prev).add(id));
  };
  const retryVideo = (id: string) => {
    setFailedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    return query.refetch();
  };

  if (query.isLoading) {
    return <p className={cn("text-sm text-muted-foreground dark:text-gray-400", className)}>Đang tải bản ghi…</p>;
  }
  if (query.isError && !query.data) {
    if (query.error instanceof ApiError && query.error.status === 403) {
      return (
        <p role="alert" className={cn("text-sm text-red-600 dark:text-red-400", className)}>
          {forbiddenMessage ?? liveGameErrorMessage(query.error, "Bạn không có quyền xem bản ghi của buổi học này.")}
        </p>
      );
    }
    return (
      <p role="alert" className={cn("text-sm text-red-600 dark:text-red-400", className)}>
        {liveGameErrorMessage(query.error, "Không tải được danh sách bản ghi.", "Không tìm thấy buổi học.")}{" "}
        <RetryButton asLink onRetry={() => query.refetch()} className="font-medium underline disabled:opacity-60" />
      </p>
    );
  }
  // Thứ tự thời gian (cũ trước) để "Phần 1" là đoạn ghi đầu tiên, dù backend trả theo thứ tự nào.
  const recordings = sortRecordingsChronologically(query.data ?? []);
  const multiPart = recordings.length > 1;
  if (recordings.length === 0) {
    return <p className={cn("text-sm text-muted-foreground dark:text-gray-400", className)}>Buổi học này chưa có bản ghi nào.</p>;
  }

  return (
    <div className={className}>
    {query.isError && <StaleDataNotice resourceLabel="danh sách bản ghi" onRetry={() => query.refetch()} className="mb-3" />}
    <ul className="space-y-3" aria-label="Bản ghi buổi học">
      {recordings.map((rec, index) => {
        const duration = formatRecordingDuration(rec.duration_seconds);
        const canPlay = rec.status === "completed" && !!rec.playback_url;
        const partLabel = multiPart ? `phần ${index + 1}/${recordings.length}` : "bản ghi";
        const videoId = `${baseId}-video-${rec.id}`;
        const failed = failedIds.has(rec.id);
        return (
          <li
            key={rec.id}
            className="rounded-lg border border-border bg-card p-3 dark:border-white/10 dark:bg-white/5"
            data-testid="recording-item"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground dark:text-gray-100">
                  {multiPart && <span data-testid="recording-part">{`Phần ${index + 1}/${recordings.length} · `}</span>}
                  {formatVnDateTime(rec.started_at)}
                </p>
                <p className="text-xs text-muted-foreground dark:text-gray-400">
                  {duration ? `Thời lượng ${duration}` : rec.status === "active" ? "Đang ghi…" : "Chưa có thời lượng"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STATUS_CLASS[rec.status])}>
                  {STATUS_LABEL[rec.status] ?? rec.status}
                </span>
                {canPlay && (
                  <button
                    type="button"
                    onClick={() => setPlayingId((id) => (id === rec.id ? null : rec.id))}
                    aria-label={`${playingId === rec.id ? "Ẩn video" : "Xem lại"} ${partLabel}`}
                    aria-expanded={playingId === rec.id}
                    aria-controls={videoId}
                    className="rounded-md bg-primary-600 px-3 py-1 text-xs font-medium text-white hover:bg-primary-700"
                  >
                    {playingId === rec.id ? "Ẩn video" : "Xem lại"}
                  </button>
                )}
              </div>
            </div>
            {rec.status === "completed" && !rec.playback_url && (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                Chưa lấy được đường dẫn xem lại. <RetryButton asLink onRetry={() => query.refetch()} className="underline" />
              </p>
            )}
            {canPlay && playingId === rec.id && failed && (
              <p id={videoId} role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">
                Không phát được {partLabel} này.{" "}
                <RetryButton asLink onRetry={() => retryVideo(rec.id)} className="underline" />
              </p>
            )}
            {canPlay && playingId === rec.id && !failed && (
              <video
                id={videoId}
                aria-label={`Video ${partLabel}, bắt đầu ${formatVnDateTime(rec.started_at)}`}
                key={rec.playback_url}
                src={rec.playback_url ?? undefined}
                controls
                preload="metadata"
                className="mt-3 w-full rounded-md bg-black"
                onError={() => onVideoError(rec.id)}
              />
            )}
          </li>
        );
      })}
    </ul>
    </div>
  );
}
