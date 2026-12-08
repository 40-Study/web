"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { buildTimelinePoints } from "@/lib/class-pulse-timeline";
import { liveAttentionTimelineService } from "@/services/live-attention-timeline.service";
import { ClassPulseTimelineChart } from "./class-pulse-timeline-chart";

/** Mỗi ô chú ý dài 30 giây: hỏi lại backend theo nhịp đó để ô vừa đóng hiện lên. */
export const TIMELINE_REFETCH_MS = 30_000;

/**
 * Biểu đồ "Tập trung theo thời gian" trong ngăn Nhịp lớp. Nguồn là các ô chú ý đã lưu ở backend (cùng dữ liệu học sinh gửi
 * mỗi 30 giây), nên tải lại trang vẫn còn đủ lịch sử; không dùng AI.
 */
export function ClassPulseTimelineSection({ sessionId }: { sessionId: string }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["live-attention-timeline", sessionId],
    queryFn: ({ signal }) => liveAttentionTimelineService.get(sessionId, signal),
    enabled: !!sessionId,
    refetchInterval: TIMELINE_REFETCH_MS,
    retry: 1,
  });
  const points = useMemo(() => buildTimelinePoints(data?.bins ?? []), [data]);
  const last = points[points.length - 1];

  return (
    <section aria-label="Tập trung theo thời gian" className="px-3 py-2" data-testid="pulse-timeline">
      <p className="text-sm font-semibold">Tập trung theo thời gian</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Tỉ lệ cả lớp đang tập trung, mỗi điểm là 30 giây.</p>
      {isPending ? (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          Đang tải biểu đồ…
        </p>
      ) : isError && points.length === 0 ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          Chưa tải được biểu đồ nhịp lớp. Sẽ thử lại sau ít giây.
        </p>
      ) : points.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground" data-testid="pulse-timeline-empty">
          Chưa có dữ liệu. Biểu đồ xuất hiện sau khoảng 30 giây kể từ khi học sinh có dữ liệu chú ý.
        </p>
      ) : (
        <div
          className="mt-2"
          role="img"
          aria-label={`Tỉ lệ cả lớp tập trung theo từng 30 giây, ${points.length} mốc. Mốc gần nhất ${last.label}: ${last.focused}/${last.learners} học sinh, ${last.focusedPct}%.`}
        >
          <ClassPulseTimelineChart points={points} />
        </div>
      )}
      {isError && points.length > 0 ? (
        <StaleDataNotice className="mt-2" resourceLabel="biểu đồ nhịp lớp" onRetry={() => refetch()} />
      ) : null}
    </section>
  );
}
