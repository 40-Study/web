"use client";

/**
 * Discussion right sidebar — trending categories and active members leaderboard
 */

import { TrendingUp, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLeaderboard } from "@/hooks/queries/use-leaderboard";
import { leaderboardEntryKey, leaderboardEntryName } from "@/lib/leaderboard-display";
import { DISCUSSION_CATEGORIES, GENERAL_DISCUSSION_CATEGORY, generalDiscussionCount } from "./discussion-categories";
import { getInitials } from "@/lib/initials";
import { Button } from "@/components/ui/button";

interface DiscussionSidebarProps {
  /** Tổng số bài theo API (không phải số bài đã tải). */
  total?: number;
  /** Tổng số bài theo từng danh mục theo API; thiếu khoá = chưa biết, hiện "–". */
  categoryCounts?: Record<string, number>;
  /** Q8-PG-04: danh sách bài lỗi nên số liệu 0/"–" sẽ sai sự thật; ẩn cột số thay vì hiện "Tất cả 0". */
  countsUnavailable?: boolean;
  activeCategory?: string;
  onCategoryChange: (cat: string | undefined) => void;
}

export function DiscussionSidebar({ total, categoryCounts = {}, countsUnavailable = false, activeCategory, onCategoryChange }: DiscussionSidebarProps) {
  const { data: leaderboard } = useLeaderboard({ limit: 5 });
  const members = leaderboard?.entries ?? [];
  const categoryRows = [
    ...DISCUSSION_CATEGORIES.map((cat) => ({ ...cat, count: categoryCounts[cat.value] })),
    { ...GENERAL_DISCUSSION_CATEGORY, count: generalDiscussionCount(total, categoryCounts) },
  ];

  return (
    <div className="space-y-5">
      {/* Trending categories */}
      <div className="bg-card rounded-2xl border border-border shadow-sm p-5">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-primary-500" />
          <h2 className="text-sm font-semibold text-foreground">Chủ đề nổi bật</h2>
        </div>
        <div className="space-y-1">
          <Button
            variant="ghost"
            onClick={() => onCategoryChange(undefined)}
            className={cn(
              "h-auto w-full justify-between rounded-xl px-3 py-2 text-sm",
              !activeCategory
                ? "bg-primary-50 font-medium text-primary-700 hover:bg-primary-50 dark:bg-primary-500/10 dark:text-primary-300"
                : "font-normal text-muted-foreground hover:bg-muted/50"
            )}
          >
            <span>Tất cả</span>
            {!countsUnavailable && <span className="text-xs text-muted-foreground">{total ?? "–"}</span>}
          </Button>
          {categoryRows.map((cat) => (
            <Button
              key={cat.value}
              variant="ghost"
              onClick={() => onCategoryChange(cat.value === activeCategory ? undefined : cat.value)}
              className={cn(
                "h-auto w-full justify-between rounded-xl px-3 py-2 text-sm",
                activeCategory === cat.value
                  ? "bg-primary-50 font-medium text-primary-700 hover:bg-primary-50 dark:bg-primary-500/10 dark:text-primary-300"
                  : "font-normal text-muted-foreground hover:bg-muted/50"
              )}
            >
              <span>
                {cat.emoji} {cat.label}
              </span>
              {!countsUnavailable && <span className="text-xs text-muted-foreground">{cat.count ?? "–"}</span>}
            </Button>
          ))}
        </div>
      </div>

      {/* Active members */}
      {members.length > 0 && (
        <div className="bg-card rounded-2xl border border-border shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-primary-500" />
            <h2 className="text-sm font-semibold text-foreground">Thành viên tích cực</h2>
          </div>
          <div className="space-y-3">
            {members.map((m, index) => {
              const name = leaderboardEntryName(m);
              const initials = getInitials(name);
              return (
                <div key={leaderboardEntryKey(m, index)} className="flex items-center gap-3">
                  {m.avatar_url ? (
                    <img src={m.avatar_url} alt={name} className="w-8 h-8 rounded-full object-cover" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-xs dark:bg-primary-500/15 dark:text-primary-300">
                      {initials}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {name}
                    </p>
                    <p className="text-xs text-muted-foreground">{Number(m.points).toLocaleString("vi-VN")} điểm</p>
                  </div>
                  <span className="text-xs font-bold text-muted-foreground">#{m.rank}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
