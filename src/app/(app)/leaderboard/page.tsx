"use client";

import { useState } from "react";
import Link from "next/link";
import { Trophy, Clock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { QueryState } from "@/components/common/query-state";
import {
  LeaderboardList,
  LeagueBadge,
  LeagueProgress,
  LEAGUES,
  getLeagueByXP,
  nextLeagueRequirement,
  formatLeaderboardXP,
} from "@/components/gamification";
import type { LeaderboardEntry, LeagueType } from "@/components/gamification";
import { cn } from "@/lib/utils";
import { useLeaderboard, useMyClassBoards, useMyRank } from "@/hooks/queries/use-leaderboard";
import type { LeaderboardEntryDTO, PeriodType } from "@/services/leaderboard.service";
import { leaderboardEntryKey, leaderboardEntryName, secondsUntilWeeklyReset } from "@/lib/leaderboard-display";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Map period của backend sang lựa chọn hiển thị trên UI
 */
/** Nhãn XP dưới mỗi dòng theo kỳ — trước đây cứng "XP tuần này" kể cả ở tab Toàn thời gian (QA3 Q11). */
const XP_LABEL_BY_PERIOD: Record<PeriodType, string> = {
  weekly: "XP tuần này",
  monthly: "XP tháng này",
  all_time: "XP tích luỹ",
};

const PERIOD_OPTIONS: { label: string; value: PeriodType }[] = [
  { label: "Tuần", value: "weekly" },
  { label: "Tháng", value: "monthly" },
  { label: "Toàn thời gian", value: "all_time" },
];

/**
 * Map backend LeaderboardEntryDTO to UI LeaderboardEntry
 * Backend has rank, display_name, points (+ user_id, user_name, full_name, avatar_url trừ người ẩn danh)
 * UI expects userId, name, avatar, level, weeklyXP, trend
 * `index`: người ẩn danh không có user_id nên khoá dòng dựa vào vị trí.
 */
function mapToUiEntry(dto: LeaderboardEntryDTO, index: number): LeaderboardEntry & { rank: number } {
  return {
    userId: leaderboardEntryKey(dto, index),
    name: leaderboardEntryName(dto),
    avatar: dto.avatar_url,
    level: undefined, // backend không trả cấp độ trong bảng xếp hạng: ẩn thay vì hiện "Cấp 0" (A-16)
    weeklyXP: dto.points,
    trend: 0, // backend doesn't expose trend
    rank: dto.rank,
  };
}

/**
 * Định dạng thời gian còn lại tới lúc reset hàng tuần (00:00 UTC thứ Hai, xem secondsUntilWeeklyReset)
 */
function formatTimeRemaining(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days} ngày ${hours} giờ`;
  if (hours > 0) return `${hours} giờ ${minutes} phút`;
  return `${minutes} phút`;
}

export default function LeaderboardPage() {
  // null = giải của chính người dùng (theo XP tích luỹ); chọn trong dropdown thì xem giải khác.
  const [pickedLeague, setPickedLeague] = useState<LeagueType | null>(null);
  const [periodType, setPeriodType] = useState<PeriodType>("weekly");
  // "" = bảng toàn hệ thống; có giá trị = bảng riêng của lớp đó (?class_id=).
  const [classId, setClassId] = useState("");

  const { data: classBoards } = useMyClassBoards();
  // Lớp đã chọn mà không còn trong danh sách (vừa rời lớp...) thì quay về bảng toàn hệ thống, tránh gọi class_id sẽ 404.
  const activeClassId = classBoards?.some((c) => c.id === classId) ? classId : "";

  const {
    data: leaderboardData,
    isLoading: isLeaderboardLoading,
    isError: isLeaderboardError,
    error: leaderboardError,
    refetch: refetchLeaderboard,
  } = useLeaderboard(
    activeClassId
      // Lớp nhỏ nên lấy tới 100 dòng: vị trí của mình trong lớp suy ra từ dòng is_me, mà /leaderboard/me chỉ có bảng toàn hệ thống.
      ? { period_type: periodType, limit: 100, class_id: activeClassId }
      : { period_type: periodType, limit: 10 },
  );

  const {
    data: myRankData,
    isLoading: isMyRankLoading,
    isError: isMyRankError,
    refetch: refetchMyRank,
  } = useMyRank({
    period_type: periodType,
  });

  // QA-A-16: giải tính theo XP TÍCH LUỸ (getLeagueByXP). Trước đây trang mặc định "Vàng" cho mọi người và đo tiến
  // độ bằng XP của kỳ đang xem (tuần), nên "Còn ... XP để lên Kim cương" không khớp giải thật của ai cả.
  const { data: allTimeRank, isLoading: isAllTimeLoading } = useMyRank({ period_type: "all_time" });
  const totalXP = allTimeRank?.entry?.points ?? 0;
  const myLeague = getLeagueByXP(totalXP);
  const selectedLeague: LeagueType = pickedLeague ?? myLeague.id;
  // Giải của mình suy từ XP tích luỹ: chưa tải xong thì chưa biết giải nào, không hiện giải mặc định với 0 XP.
  const leagueLoading = isAllTimeLoading && !pickedLeague;

  const currentLeague = LEAGUES.find((l) => l.id === selectedLeague) || LEAGUES[0];
  const nextLeagueIndex = LEAGUES.findIndex((l) => l.id === selectedLeague) + 1;
  const nextLeague = LEAGUES[nextLeagueIndex];

  const timeRemaining = secondsUntilWeeklyReset();

  // Map backend entries to UI format
  const entries: (LeaderboardEntry & { rank: number })[] =
    leaderboardData?.entries.map(mapToUiEntry) ?? [];

  // Chính mình luôn có user_id thật (backend không ẩn danh với chính chủ), nên so được với dòng trong danh sách.
  // Bảng lớp: /leaderboard/me không có class_id nên lấy dòng is_me trong chính bảng đó, không dùng hạng toàn hệ thống.
  const myClassIndex = activeClassId ? (leaderboardData?.entries.findIndex((e) => e.is_me) ?? -1) : -1;
  const myEntry = activeClassId
    ? myClassIndex >= 0 && leaderboardData
      ? mapToUiEntry(leaderboardData.entries[myClassIndex], myClassIndex)
      : null
    : myRankData?.entry
      ? mapToUiEntry(myRankData.entry, 0)
      : null;
  const myUserId = myEntry?.userId ?? "";

  // Bảng lớp không cần hạng toàn hệ thống nên không chờ/không lỗi theo /leaderboard/me.
  const isLoading = isLeaderboardLoading || (!activeClassId && isMyRankLoading);
  // Q10 #148 L1: lỗi của /leaderboard/me KHÔNG biến cả bảng thành "lỗi" hay "dữ liệu cũ": bảng đã tải xong vẫn đúng, chỉ
  // thiếu hạng của mình. QueryState chỉ theo query của bảng; hạng của mình có thông báo riêng (cùng một notice).
  const leaderboardStale = isLeaderboardError && leaderboardData !== undefined;
  const rankFailed = !activeClassId && isMyRankError;

  return (
    <div className="container max-w-4xl mx-auto px-4 py-8">
      {/* Page header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="p-3 bg-yellow-100 dark:bg-yellow-900/30 rounded-xl">
          <Trophy className="h-8 w-8 text-yellow-600 dark:text-yellow-400" />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-foreground">Bảng xếp hạng</h1>
          <p className="text-muted-foreground">Thi đua cùng bạn bè và leo hạng mỗi ngày</p>
        </div>
      </div>

      {/* Phạm vi: toàn hệ thống hoặc một lớp của mình (học viên/giảng viên của lớp đó) */}
      {classBoards && classBoards.length > 0 && (
        <div className="flex gap-2 mb-3 flex-wrap items-center" role="group" aria-label="Phạm vi bảng xếp hạng">
          <span className="text-sm text-muted-foreground mr-1">Phạm vi:</span>
          <Button
            variant={activeClassId === "" ? "default" : "outline"}
            size="sm"
            aria-pressed={activeClassId === ""}
            onClick={() => setClassId("")}
          >
            Toàn hệ thống
          </Button>
          {classBoards.map((c) => (
            <Button
              key={c.id}
              variant={activeClassId === c.id ? "default" : "outline"}
              size="sm"
              aria-pressed={activeClassId === c.id}
              onClick={() => setClassId(c.id)}
            >
              {c.name}
            </Button>
          ))}
        </div>
      )}

      {/* Period selector */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {PERIOD_OPTIONS.map((opt) => (
          <Button
            key={opt.value}
            variant={periodType === opt.value ? "default" : "outline"}
            size="sm"
            onClick={() => setPeriodType(opt.value)}
          >
            {opt.label}
          </Button>
        ))}
      </div>

      {/* League selector and timer */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        {/* League dropdown */}
        <div className="relative flex-1">
          <Select value={selectedLeague} onValueChange={(value) => setPickedLeague(value as LeagueType)}>
            <SelectTrigger
              aria-label="Chọn giải để xem"
              className="h-auto w-full rounded-2xl bg-card p-4 text-base"
            >
              {leagueLoading ? (
                <div className="flex items-center gap-3" aria-hidden="true">
                  <Skeleton variant="circular" className="size-9" />
                  <div className="space-y-2">
                    <Skeleton variant="text" className="w-28" />
                    <Skeleton variant="text" className="h-3 w-24" />
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="text-3xl">{currentLeague.icon}</span>
                  <div className="text-left">
                    <p className="font-semibold text-foreground">
                      Giải {currentLeague.name}
                    </p>
                    <p className="text-sm text-muted-foreground">Chọn giải để xem</p>
                  </div>
                </div>
              )}
            </SelectTrigger>
            <SelectContent className="rounded-2xl">
              {LEAGUES.map((league) => (
                <SelectItem key={league.id} value={league.id} textValue={league.name} className="p-3 pl-8">
                  <span className="flex items-center gap-3">
                    <span className="text-2xl">{league.icon}</span>
                    <span className="font-medium text-foreground">{league.name}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Timer: chỉ có nghĩa với bảng tuần; đồng hồ duy nhất của trang (banner không lặp lại) */}
        {periodType === "weekly" && (
          <Card className="p-4 flex items-center gap-3 sm:w-auto">
            <Clock className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">Làm mới sau</p>
              <p className="font-mono font-bold text-lg text-foreground">
                {formatTimeRemaining(timeRemaining)}
              </p>
            </div>
          </Card>
        )}
      </div>

      {/* League header banner */}
      {leagueLoading ? (
        <Card className="mb-6 p-6" role="status" aria-busy="true">
          <span className="sr-only">Đang tải giải đấu…</span>
          <div className="flex items-center gap-4" aria-hidden="true">
            <Skeleton variant="circular" className="size-14" />
            <div className="space-y-2">
              <Skeleton className="h-7 w-44" />
              <Skeleton variant="text" className="w-56" />
            </div>
          </div>
        </Card>
      ) : (
        <Card className={cn("mb-6 overflow-hidden", currentLeague.color)}>
          <div className="p-6 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <span className="text-5xl">{currentLeague.icon}</span>
                <div>
                  <h2 className="text-2xl font-bold">Giải {currentLeague.name}</h2>
                  <p className="opacity-90">{nextLeagueRequirement(nextLeague)}</p>
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Your position summary */}
      {myEntry && (
        <Card className="p-4 mb-6 bg-primary-50 dark:bg-primary-900/20 border-primary-200 dark:border-primary-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-primary-100 dark:bg-primary-900/30 rounded-full flex items-center justify-center">
                <span className="text-xl font-bold text-primary-600 dark:text-primary-400">
                  #{myEntry.rank}
                </span>
              </div>
              <div>
                <p className="font-semibold text-foreground">Vị trí của bạn</p>
                <p className="text-sm text-muted-foreground">
                  {/* Toàn thời gian là XP tích luỹ, không phải "trong kỳ này" (QA4 S10). */}
                  {formatLeaderboardXP(myEntry.weeklyXP, periodType === "all_time")} {XP_LABEL_BY_PERIOD[periodType]}
                </p>
              </div>
            </div>
            <div className="text-right">
              <LeagueBadge league={myLeague.id} size="sm" />
            </div>
          </div>
        </Card>
      )}

      {/* League progress */}
      <Card className="p-4 mb-6">
        <h3 className="font-semibold mb-3 text-foreground">Tiến độ giải đấu</h3>
        {/* Luôn là giải CỦA MÌNH theo XP tích luỹ, không phụ thuộc giải đang xem hay kỳ đang chọn. */}
        {isAllTimeLoading ? (
          <div role="status" aria-busy="true" className="space-y-2">
            <span className="sr-only">Đang tải tiến độ…</span>
            <Skeleton variant="text" className="w-40" aria-hidden="true" />
            <Skeleton className="h-3 w-full rounded-full" aria-hidden="true" />
          </div>
        ) : (
          <LeagueProgress currentXP={totalXP} currentLeague={myLeague.id} />
        )}
      </Card>

      {/* Leaderboard list */}
      {(leaderboardStale || rankFailed) && (
        <StaleDataNotice
          message={
            !leaderboardStale && myRankData === undefined
              ? "Chưa tải được hạng của bạn. Bảng xếp hạng vẫn hiển thị."
              : undefined
          }
          onRetry={() =>
            Promise.all([leaderboardStale && refetchLeaderboard(), rankFailed && refetchMyRank()])
          }
        />
      )}
      <QueryState
        showStaleNotice={false}
        hasData={leaderboardData !== undefined}
        isLoading={isLoading}
        isError={isLeaderboardError}
        error={leaderboardError}
        isEmpty={entries.length === 0}
        emptyTitle="Chưa có ai trên bảng xếp hạng"
        emptyDescription="Hãy là người đầu tiên hoàn thành bài học trong kỳ này."
        onRetry={() => refetchLeaderboard()}
      >
        <LeaderboardList
          entries={entries}
          currentUserId={myUserId}
          currentUserEntry={myEntry ?? undefined}
          xpLabel={XP_LABEL_BY_PERIOD[periodType]}
          cumulative={periodType === "all_time"}
        />
      </QueryState>

      {/* Bottom CTA */}
      <div className="mt-8 text-center">
        <p className="text-muted-foreground mb-4">
          Hoàn thành thêm bài học để leo hạng trên bảng xếp hạng!
        </p>
        <Link href="/courses">
          <Button size="lg">Bắt đầu học</Button>
        </Link>
      </div>
    </div>
  );
}
