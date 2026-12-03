"use client";

import { useId, useState } from "react";
import { BarChart3, ChevronDown, ChevronUp, Loader2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordingList } from "@/components/meet/recording-list";
import { SessionAnalyticsReport } from "@/components/evaluations/session-analytics-report";
import { ChildSectionError } from "@/components/parent/child-section-error";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { usePagedLiveSessions } from "@/hooks/queries/use-paged-live-sessions";
import { useLivestreamRecordings } from "@/app/(live)/rooms/[roomName]/use-livestream-recording";
import { ApiError } from "@/lib/errors";
import { formatLiveDate, formatLiveTimeRange } from "@/lib/live-session-display";
import { parentChildLiveSessionsService, type ChildLiveSession } from "@/services/parent-child-live-sessions.service";

const PAGE_SIZE = 20;

/** Bản ghi của một buổi, chỉ tải khi phụ huynh mở buổi đó (không gọi N lần cho cả danh sách). */
function SessionRecordings({ sessionId }: { sessionId: string }) {
  const recordings = useLivestreamRecordings(sessionId);
  // 403 ở đây: con đã rời lớp, bị mời khỏi buổi, hoặc liên kết phụ huynh hết hiệu lực. Backend không cho biết trường hợp
  // nào, nên câu báo nêu cả ba; thử lại không giúp gì.
  return (
    <RecordingList
      query={recordings}
      className="mt-3"
      forbiddenMessage="Bạn không còn xem được bản ghi buổi này của con (con đã rời lớp, bị mời khỏi buổi, hoặc liên kết phụ huynh hết hiệu lực)."
    />
  );
}

function SessionRow({ session, childId }: { session: ChildLiveSession; childId: string }) {
  const [open, setOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const panelId = useId();
  const reportPanelId = useId();
  const start = session.started_at || session.scheduled_at;
  const when = [formatLiveDate(start), formatLiveTimeRange(start, session.ended_at || session.scheduled_end_at)]
    .filter(Boolean)
    .join(" · ");
  const noRecording = session.has_recording === false;
  return (
    <li className="rounded-2xl border border-border bg-card p-4" data-testid="child-recording-session">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{session.title}</p>
          <p className="text-sm text-muted-foreground">{[session.class_name, when].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-expanded={reportOpen}
            aria-controls={reportPanelId}
            aria-label={`${reportOpen ? "Thu gọn báo cáo tập trung" : "Xem báo cáo tập trung"}: ${session.title}`}
            onClick={() => setReportOpen((v) => !v)}
            className="gap-1"
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            {reportOpen ? "Thu gọn báo cáo" : "Báo cáo tập trung"}
          </Button>
          {noRecording ? (
            <span className="text-sm text-muted-foreground">Không có bản ghi</span>
          ) : (
            <Button
              variant="outline"
              size="sm"
              aria-expanded={open}
              aria-controls={panelId}
              aria-label={`${open ? "Thu gọn bản ghi" : "Xem bản ghi"}: ${session.title}`}
              onClick={() => setOpen((v) => !v)}
              className="gap-1"
            >
              {open ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
              {open ? "Thu gọn" : "Xem bản ghi"}
            </Button>
          )}
        </div>
      </div>
      {reportOpen && (
        <div id={reportPanelId} className="mt-3">
          <SessionAnalyticsReport scope={{ session_id: session.id }} userId={childId} />
        </div>
      )}
      {open && (
        <div id={panelId}>
          <SessionRecordings sessionId={session.id} />
        </div>
      )}
    </li>
  );
}

/**
 * Tab "Bản ghi" của trang con: các buổi live ĐÃ KẾT THÚC thuộc lớp con đang học, mở từng buổi để xem lại bản ghi ngay
 * trong trang (phụ huynh không vào được /rooms). Chỉ đọc; quyền do backend xét theo liên kết phụ huynh đang hiệu lực.
 */
export function ChildRecordingsTab({ childId }: { childId: string }) {
  const q = usePagedLiveSessions(
    ["parent-child-live-sessions", childId, "ended"],
    (page, pageSize) => parentChildLiveSessionsService.listEnded(childId, page, pageSize),
    PAGE_SIZE,
    !!childId
  );

  if (q.isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
      </div>
    );
  }
  if (q.isError && !q.data) {
    if (q.error instanceof ApiError && (q.error.status === 403 || q.error.status === 404)) {
      return <p className="py-8 text-center text-sm text-muted-foreground">Bạn chưa xem được bản ghi buổi học của con.</p>;
    }
    return <ChildSectionError label="danh sách buổi học" onRetry={() => q.refetch()} />;
  }
  if (q.sessions.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Chưa có buổi học trực tuyến nào đã kết thúc.</p>;
  }

  return (
    <section aria-label="Bản ghi buổi học" className="space-y-3">
      <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
        <Video className="h-4 w-4 text-primary-600" aria-hidden="true" />
        Buổi học đã kết thúc
      </h2>
      {/* Refetch nền lỗi mà còn danh sách đã tải: giữ danh sách và báo "Thử lại". */}
      {q.isError && <StaleDataNotice resourceLabel="danh sách buổi học" onRetry={() => q.refetch()} />}
      <ul className="space-y-3">
        {q.sessions.map((s) => (
          <SessionRow key={s.id} session={s} childId={childId} />
        ))}
      </ul>
      <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
        {q.total > PAGE_SIZE && (
          <p data-testid="child-recordings-loaded-count">
            Đang hiện {q.sessions.length}/{Math.max(q.total, q.sessions.length)} buổi
          </p>
        )}
        {q.hasNextPage && (
          <Button variant="outline" onClick={() => void q.fetchNextPage()} isLoading={q.isFetchingNextPage}>
            Tải thêm buổi
          </Button>
        )}
      </div>
    </section>
  );
}
