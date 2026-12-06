"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Medal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useContestLeaderboard } from "@/hooks/queries/use-contests";
import { contestErrorCode, contestErrorMessage } from "@/lib/contest/contest-errors";
import {
  contestRevealAt,
  formatContestDuration,
  formatContestPercent,
  formatContestScore,
  resolveLeaderboardVisibility,
} from "@/lib/contest/contest-format";
import { cn } from "@/lib/utils";
import type { ContestPhase } from "@/types/contest";
import { ContestLoading } from "./contest-states";
import { useServerCountdown } from "./use-server-countdown";

const MEDAL_COLOR: Record<number, string> = { 1: "text-amber-500", 2: "text-muted-foreground", 3: "text-orange-600 dark:text-orange-400" };

interface ContestLeaderboardProps {
  contestId: string;
  phase: ContestPhase;
  endTime: string;
  serverTime: string;
  /** `dataUpdatedAt` của truy vấn chi tiết — xem useServerCountdown. */
  receivedAt?: number;
  live?: boolean;
}

/**
 * BXH (#16): công khai từ `end_time + 30s` (ĐÍNH CHÍNH 2), backend trả 403 trước mốc đó. Trong
 * 30 giây ân hạn component tự đếm ngược theo giờ server và bật truy vấn đúng lúc qua mốc — không
 * gọi sớm (sẽ nhận 403) và không bắt người dùng tải lại trang.
 */
export function ContestLeaderboard({ contestId, phase, endTime, serverTime, receivedAt, live = false }: ContestLeaderboardProps) {
  const [page, setPage] = useState(1);
  const revealAt = contestRevealAt(endTime);
  const revealRemaining = useServerCountdown(phase === "ENDED" ? revealAt : null, serverTime, undefined, receivedAt);
  const visibility = live ? { visible: true as const } : resolveLeaderboardVisibility(phase, revealAt, revealRemaining);
  // G25: BXH trực tiếp poll tới giờ kết thúc. Đổi giờ server sang đồng hồ máy khách bằng độ lệch lúc nhận chi tiết
  // (receivedAt - server_time) để máy lệch giờ không poll quá hoặc dừng sớm.
  const serverMs = Date.parse(serverTime);
  const clockSkew = receivedAt !== undefined && Number.isFinite(serverMs) ? receivedAt - serverMs : 0;
  const endMs = Date.parse(endTime);
  const pollUntil = live && phase === "ACTIVE" && Number.isFinite(endMs) ? endMs + clockSkew : null;
  const query = useContestLeaderboard(contestId, page, visibility.visible, pollUntil);

  if (!visibility.visible) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        {visibility.message}
      </p>
    );
  }
  if (query.isLoading) return <ContestLoading kind="table" label="Đang tải bảng xếp hạng…" />;
  if (query.error) {
    const hidden = contestErrorCode(query.error) === "CONTEST_LEADERBOARD_HIDDEN";
    return (
      <div className="space-y-2 text-sm" role={hidden ? "status" : "alert"}>
        <p className={hidden ? "text-muted-foreground" : "text-red-600 dark:text-red-400"}>{contestErrorMessage(query.error)}</p>
        {!hidden && (
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Thử lại
          </Button>
        )}
      </div>
    );
  }
  const data = query.data;
  if (!data || data.items.length === 0) {
    return <p className="text-sm text-muted-foreground">Chưa có ai nộp bài trong cuộc thi này.</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {data.finalized ? "Kết quả đã được chốt chính thức." : "Xếp hạng tạm thời, chờ quản trị viên chốt kết quả."} Điểm bằng nhau thì
        ai nộp trước xếp trên.
      </p>
      <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border">
        {data.items.map((row) => (
          <li
            key={`${row.rank}-${row.user_name}`}
            className={cn("flex items-center gap-3 px-3 py-2.5", row.is_me && "bg-primary-50 dark:bg-primary-500/10")}
          >
            <span className="flex w-8 shrink-0 justify-center font-bold text-foreground">
              {row.rank <= 3 ? <Medal className={cn("h-5 w-5", MEDAL_COLOR[row.rank])} aria-label={`Hạng ${row.rank}`} /> : row.rank}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">
                {row.user_name}
                {row.is_me && <span className="ml-1.5 text-xs font-semibold text-primary-700 dark:text-primary-300">(Bạn)</span>}
              </p>
              <p className="text-xs text-muted-foreground">{formatContestDuration(row.time_spent_seconds)}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-semibold text-foreground">
                {formatContestScore(row.score)}/{formatContestScore(row.total_points)}
              </p>
              <p className="text-xs text-muted-foreground">{formatContestPercent(row.percentage)}</p>
            </div>
          </li>
        ))}
      </ol>
      {data.total_pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Trang trước">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <span className="text-sm text-muted-foreground">
            {data.page}/{data.total_pages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= data.total_pages} onClick={() => setPage((p) => p + 1)} aria-label="Trang sau">
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
