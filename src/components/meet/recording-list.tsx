"use client";

import { SectionSkeleton } from "@/components/ui/page-skeletons";
import { useId, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/errors";
import type { UseQueryResult } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RetryButton } from "@/components/common/retry-button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { cn } from "@/lib/utils";
import { isPlayableRecordingUrl } from "@/lib/recording-playback-url";
import { recordingSource, type LivestreamRecording } from "@/services/livestream-recording.service";
import { formatRecordingDuration, sortRecordingParts, statusChip } from "./recording-list-format";

export { formatRecordingDuration, sortRecordingParts } from "./recording-list-format";

const EXTERNAL_LINK_DEAD = "Link bản ghi đã hết hạn hoặc không còn truy cập được.";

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
    return <SectionSkeleton kind="list" count={3} label="Đang tải bản ghi" className={className} />;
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
  // Link ngoài thường không có giờ bắt đầu thật (backend để trống hoặc gán chung giờ buổi): ngày giờ trùng nhau không giúp
  // phân biệt các phần, nên khi đó dòng tiêu đề ghi thời lượng thay cho ngày giờ.
  const startCounts = new Map<string, number>();
  for (const r of recordings) if (r.started_at) startCounts.set(r.started_at, (startCounts.get(r.started_at) ?? 0) + 1);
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
        const durationText = duration ? `Thời lượng ${duration}` : rec.status === "active" ? "Đang ghi…" : "Chưa có thời lượng";
        const external = recordingSource(rec) === "external";
        const startUnhelpful = !rec.started_at || (startCounts.get(rec.started_at) ?? 0) > 1;
        const titleByDuration = external && startUnhelpful;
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
                  {titleByDuration ? (duration ?? "Chưa có thời lượng") : formatVnDateTime(rec.started_at)}
                </p>
                {!titleByDuration && <p className="text-xs text-muted-foreground dark:text-gray-400">{durationText}</p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={chip.variant}>{chip.label}</Badge>
                {canPlay && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setPlaying(isPlaying ? null : { id: rec.id, src: rec.playback_url as string })}
                    aria-label={`${isPlaying ? "Ẩn video" : "Xem lại"} ${partLabel}`}
                    aria-expanded={isPlaying}
                    aria-controls={videoId}
                    className="h-auto rounded-md px-3 py-1 text-xs"
                  >
                    {isPlaying ? "Ẩn video" : "Xem lại"}
                  </Button>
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
                aria-label={titleByDuration ? `Video ${partLabel}` : `Video ${partLabel}, bắt đầu ${formatVnDateTime(rec.started_at)}`}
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
