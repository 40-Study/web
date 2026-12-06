"use client";

import { Flame, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { RetryButton } from "@/components/common/retry-button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { useMyStreak, usePurchaseStreakFreeze } from "@/hooks/queries/use-streak";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import { cn } from "@/lib/utils";
import { StreakFreeze } from "./streak-freeze";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * G19: chuỗi ngày học + mua thẻ đóng băng bằng xu (GET /gamification/streak/me, POST .../freeze/purchase).
 * Lỗi mua (vd. 409 INSUFFICIENT_COINS) hiện ngay dưới nút, ngoài toast, để người dùng biết vì sao chưa mua được.
 */
export function StreakPanel({ className }: { className?: string }) {
  const streak = useMyStreak();
  const purchase = usePurchaseStreakFreeze();

  if (streak.isLoading) {
    return (
      <div role="status" aria-busy="true" className={cn("space-y-3", className)}>
        <span className="sr-only">Đang tải chuỗi ngày học…</span>
        <Skeleton className="h-16 w-full rounded-xl" aria-hidden="true" />
        <Skeleton className="h-9 w-40" aria-hidden="true" />
      </div>
    );
  }
  if (streak.isError && !streak.data) {
    return (
      <p role="alert" className={cn("text-sm text-red-600 dark:text-red-400", className)}>
        Không tải được chuỗi ngày học.{" "}
        <RetryButton asLink onRetry={() => streak.refetch()} className="font-medium underline disabled:opacity-60" />
      </p>
    );
  }
  const data = streak.data;
  if (!data) return null;

  return (
    <div className={cn("grid gap-4 sm:grid-cols-2", className)}>
      {streak.isError && (
        <StaleDataNotice resourceLabel="chuỗi ngày học" onRetry={() => streak.refetch()} className="sm:col-span-2" />
      )}
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">
            <Flame className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Chuỗi ngày học hiện tại</p>
            <p className="text-2xl font-bold text-foreground dark:text-white" data-testid="current-streak">
              {data.current_streak} ngày
            </p>
          </div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
          Dài nhất: {data.longest_streak} ngày
        </p>
        <p className="mt-2 text-xs text-muted-foreground">Hoàn thành ít nhất một bài học mỗi ngày (giờ Việt Nam) để nối dài chuỗi.</p>
      </Card>
      <StreakFreeze
        streakFreezes={data.freeze_count}
        priceCoins={data.freeze_price_coins}
        buying={purchase.isPending}
        error={purchase.isError ? liveGameErrorMessage(purchase.error, "Không mua được thẻ, vui lòng thử lại.") : null}
        onBuyFreeze={() => purchase.mutate()}
      />
    </div>
  );
}
