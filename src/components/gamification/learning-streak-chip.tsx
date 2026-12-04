"use client";

import { Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMyLearningStreak } from "@/hooks/queries/use-student-insights";
import { cn } from "@/lib/utils";

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** "YYYY-MM-DD" → nhãn thứ (đọc theo lịch, không qua múi giờ). */
export function weekdayLabel(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return "";
  return WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/**
 * Chuỗi ngày học ở header học viên (GET /student/learning-streak): con số nhỏ cạnh xu, bấm xem 7 ngày gần nhất.
 * Đã học hôm nay: màu streak. Chưa học (chuỗi sắp đứt): xám kèm lời nhắc. Chuỗi 0: chỉ biểu tượng xám.
 * Hook chỉ gọi API khi vai đang dùng là học sinh; vai khác không vẽ gì.
 */
export function LearningStreakChip({ className }: { className?: string }) {
  const { data } = useMyLearningStreak();
  if (!data) return null;

  const streak = data.current_streak;
  const lit = streak > 0 && data.active_today;
  const label =
    streak === 0
      ? "Chuỗi học: chưa có, xem chi tiết"
      : `Chuỗi học ${streak} ngày${data.active_today ? "" : ", chưa học hôm nay"}, xem chi tiết`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={cn(
            "h-auto gap-1 rounded-full px-2 py-1.5 text-[13px] font-bold hover:bg-muted",
            lit ? "text-streak dark:text-streak-light" : "text-muted-foreground",
            className
          )}
          aria-label={label}
          title={data.at_risk ? `Học 1 bài hôm nay để giữ chuỗi ${streak} ngày` : undefined}
        >
          <Flame className="h-4 w-4" aria-hidden="true" />
          {streak > 0 && <span aria-hidden="true">{streak}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 text-[13px]" aria-label="Chuỗi học">
        {streak === 0 ? (
          <p className="font-semibold">Học 1 bài hôm nay để bắt đầu chuỗi</p>
        ) : (
          <p>
            <b>Chuỗi {streak} ngày</b> <span className="text-muted-foreground">· dài nhất {data.longest_streak}</span>
          </p>
        )}
        {data.at_risk && <p className="mt-1 text-muted-foreground">Học 1 bài hôm nay để giữ chuỗi.</p>}
        {data.last_7_days.length > 0 && (
          <ul className="mt-2.5 flex gap-1.5" aria-label="7 ngày gần nhất">
            {data.last_7_days.map((d) => (
              <li key={d.date} className="flex-1 text-center text-[11px] text-muted-foreground">
                <span
                  className={cn(
                    "mx-auto mb-1 block h-2.5 w-2.5 rounded-full border-[1.5px]",
                    d.active ? "border-streak bg-streak" : "border-input"
                  )}
                  aria-hidden="true"
                />
                {weekdayLabel(d.date)}
                <span className="sr-only">{d.active ? ": có học" : ": không học"}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2.5 text-xs text-muted-foreground">
          Một ngày được tính khi học bài, nộp bài tập hoặc tham gia buổi học.
        </p>
      </PopoverContent>
    </Popover>
  );
}
