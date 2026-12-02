"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/errors";
import type { UseQueryResult } from "@tanstack/react-query";
import { RetryButton } from "@/components/common/retry-button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { cn } from "@/lib/utils";
import { isPlayableRecordingUrl } from "@/lib/recording-playback-url";
import {
  recordingSource,
  type LivestreamRecording,
  type RecordingStatus,
} from "@/services/livestream-recording.service";

/** Bản ghi đã xong thì chip nói nguồn phát (link ngoài hay file trên hệ thống) thay cho "Đã lưu" chung chung. */
function statusChip(rec: LivestreamRecording): { label: string; className: string } {
  if (rec.status === "completed" && recordingSource(rec) === "external") {
    return { label: "Link ngoài", className: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" };
  }
  if (rec.status === "completed") return { label: "Đã lưu trên hệ thống", className: STATUS_CLASS.completed };
  return { label: STATUS_LABEL[rec.status] ?? rec.status, className: STATUS_CLASS[rec.status] ?? STATUS_CLASS.failed };
}

const EXTERNAL_LINK_DEAD = "Link bản ghi đã hết hạn hoặc không còn truy cập được.";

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

/**
 * Thứ tự phần, cùng luật với backend: số phần GV nhập (`part`) tăng dần, bản không có số phần xuống sau; rồi giờ bắt đầu
 * tăng dần (thiếu giờ xuống cuối); bằng nhau giữ thứ tự gốc. Sắp lại ở client để đúng dù backend trả theo thứ tự nào.
 */
export function sortRecordingParts<T extends { started_at?: string | null; part?: number | null }>(recordings: readonly T[]): T[] {
  const key = (v: number) => (Number.isNaN(v) ? Number.POSITIVE_INFINITY : v);
  const partOf = (r: T) => key(typeof r.part === "number" ? r.part : Number.NaN);
  const at = (r: T) => key(r.started_at ? Date.parse(r.started_at) : Number.NaN);
  const cmp = (x: number, y: number) => (x === y ? 0 : x < y ? -1 : 1);
  return [...recordings].sort((a, b) => cmp(partOf(a), partOf(b)) || cmp(at(a), at(b)));
}

/**
 * Danh sách bản ghi xem lại của một phiên live (GET /livestream/:id/recordings). `playback_url` là presigned MinIO hạn
 * 1 giờ: video báo lỗi tải (thường do URL hết hạn) thì tải lại danh sách để lấy URL mới thay vì để player chết. Chỉ tự
 * thử lại MỘT lần cho mỗi bản ghi: MinIO sập thì URL mới cũng lỗi, tự refetch mãi thành vòng lặp; lần sau báo lỗi và
 * để người xem bấm thử lại. Link ngoài thì URL không đổi khi tải lại danh sách, nên báo ngay link hết hạn/không truy
 * cập được (kèm "Thử lại") thay vì để khung video đen.
 */
export function RecordingList({
  query,
  className,
  forbiddenMessage,
  renderActions,
}: {
  query: Pick<UseQueryResult<LivestreamRecording[]>, "data" | "isLoading" | "isError" | "error" | "refetch">;
  className?: string;
  /** Câu báo khi backend từ chối (403). Lỗi quyền thì "Thử lại" vô ích nên không hiện nút. */
  forbiddenMessage?: string;
  /** Thao tác thêm cho từng bản ghi (vd. GV "Lưu về hệ thống"), hiện dưới dòng thông tin. */
  renderActions?: (rec: LivestreamRecording) => ReactNode;
}) {
  // Bản đang phát và URL CHỐT lúc bấm "Xem lại". Mỗi lần poll backend ký lại URL presigned (đổi X-Amz-Date): nếu video
  // đi theo `rec.playback_url` thì mỗi lần poll nó tải lại và nhảy về 0:00. Chỉ thay src khi video lỗi hoặc bấm thử lại.
  const [playing, setPlaying] = useState<{ id: string; src: string } | null>(null);
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set());
  const autoRetried = useRef(new Set<string>());
  const latestData = useRef(query.data);
  latestData.current = query.data;
  const baseId = useId();

  /** Tải lại danh sách rồi gắn URL mới (nếu có) cho bản đang phát. */
  const refreshSrc = async (id: string) => {
    const result = await query.refetch();
    const fresh = (result?.data ?? latestData.current)?.find((r) => r.id === id);
    const url = fresh?.playback_url;
    if (fresh && isPlayableRecordingUrl(url, recordingSource(fresh) === "external")) {
      setPlaying((p) => (p?.id === id ? { id, src: url } : p));
    }
    return result;
  };
  const onVideoError = (id: string, external: boolean) => {
    if (!external && !autoRetried.current.has(id)) {
      autoRetried.current.add(id);
      void refreshSrc(id);
      return;
    }
    setFailedIds((prev) => new Set(prev).add(id));
  };
  // Lấy URL mới XONG rồi mới bỏ trạng thái lỗi: bỏ trước thì video gắn lại URL cũ đã hết hạn, lỗi ngay và người xem
  // phải bấm lần hai.
  const retryVideo = async (id: string) => {
    const result = await refreshSrc(id);
    setFailedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    return result;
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
  const recordings = sortRecordingParts(query.data ?? []);
  const multiPart = recordings.length > 1;
  if (recordings.length === 0) {
    return <p className={cn("text-sm text-muted-foreground dark:text-gray-400", className)}>Buổi học này chưa có bản ghi nào.</p>;
  }

  return (
    <div className={className}>
    {query.isError && <StaleDataNotice resourceLabel="danh sách bản ghi" onRetry={() => query.refetch()} className="mb-3" />}
    {/* tabIndex -1: nơi nhận focus khi bản ghi đang thao tác biến mất (vd. vừa xoá) để focus không rơi về <body>. */}
    <ul className="space-y-3 focus:outline-none" aria-label="Bản ghi buổi học" tabIndex={-1} data-recording-list>
      {recordings.map((rec, index) => {
        const duration = formatRecordingDuration(rec.duration_seconds);
        const external = recordingSource(rec) === "external";
        const canPlay = rec.status === "completed" && isPlayableRecordingUrl(rec.playback_url, external);
        const isPlaying = playing?.id === rec.id;
        const partLabel = multiPart ? `phần ${index + 1}/${recordings.length}` : "bản ghi";
        const videoId = `${baseId}-video-${rec.id}`;
        const failed = failedIds.has(rec.id);
        const chip = statusChip(rec);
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
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", chip.className)}>{chip.label}</span>
                {canPlay && (
                  <button
                    type="button"
                    onClick={() => setPlaying(isPlaying ? null : { id: rec.id, src: rec.playback_url as string })}
                    aria-label={`${isPlaying ? "Ẩn video" : "Xem lại"} ${partLabel}`}
                    aria-expanded={isPlaying}
                    aria-controls={videoId}
                    className="rounded-md bg-primary-600 px-3 py-1 text-xs font-medium text-white hover:bg-primary-700"
                  >
                    {isPlaying ? "Ẩn video" : "Xem lại"}
                  </button>
                )}
              </div>
            </div>
            {rec.status === "completed" && !canPlay && (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                Chưa lấy được đường dẫn xem lại. <RetryButton asLink onRetry={() => query.refetch()} className="underline" />
              </p>
            )}
            {canPlay && isPlaying && failed && (
              <p id={videoId} role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">
                {external ? EXTERNAL_LINK_DEAD : `Không phát được ${partLabel} này.`}{" "}
                <RetryButton asLink onRetry={() => retryVideo(rec.id)} className="underline" />
              </p>
            )}
            {canPlay && isPlaying && !failed && (
              <video
                id={videoId}
                aria-label={`Video ${partLabel}, bắt đầu ${formatVnDateTime(rec.started_at)}`}
                key={rec.id}
                src={playing?.src}
                controls
                preload="metadata"
                className="mt-3 w-full rounded-md bg-black"
                onError={() => onVideoError(rec.id, external)}
              />
            )}
            {renderActions?.(rec)}
          </li>
        );
      })}
    </ul>
    </div>
  );
}
