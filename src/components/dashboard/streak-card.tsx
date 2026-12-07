"use client";

import { Flame } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StreakCardProps {
  currentStreak: number;
  longestStreak: number;
  hasStreakToday: boolean;
  /** 7 ngày gần nhất theo ngày VN từ GET /student/learning-streak; có thì tuần tô theo ngày học thật. */
  last7Days?: { date: string; active: boolean }[];
  className?: string;
}

const WEEKDAY_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WEEKDAY_LONG = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"];

/**
 * Trả về 7 cờ (T2..CN) cho biết ngày nào nằm trong chuỗi hiện tại.
 * Chuỗi đếm ngược từ hôm nay (nếu đã học hôm nay) hoặc từ hôm qua.
 * `todayIndex`: 0 = T2 ... 6 = CN.
 */
export function getWeekStreakFlags(
  currentStreak: number,
  hasStreakToday: boolean,
  todayIndex: number
): boolean[] {
  const flags = new Array<boolean>(7).fill(false);
  const lastActive = hasStreakToday ? todayIndex : todayIndex - 1;
  for (let i = 0; i < currentStreak; i++) {
    const idx = lastActive - i;
    if (idx < 0) break; // chuỗi kéo sang tuần trước, không hiển thị ở lịch tuần này
    flags[idx] = true;
  }
  return flags;
}

/** Ngày VN hôm nay dạng YYYY-MM-DD (ranh giới ngày theo Asia/Ho_Chi_Minh, không theo múi giờ trình duyệt). */
function vnTodayYmd(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
}

/** Thứ của ngày YYYY-MM-DD, 0 = T2 ... 6 = CN (đọc theo lịch, không qua múi giờ). */
function weekdayIndex(ymd: string): number {
  return (new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/**
 * 7 cờ (T2..CN) của tuần chứa `todayYmd`, tô theo ngày có học thật trong `last7Days` (7 ngày kết thúc ở hôm nay nên luôn
 * phủ phần đã qua của tuần này). Ngày chưa tới trong tuần luôn false.
 */
export function getWeekActiveFlags(last7Days: { date: string; active: boolean }[], todayYmd: string): boolean[] {
  const active = new Set(last7Days.filter((d) => d.active).map((d) => d.date));
  const todayIndex = weekdayIndex(todayYmd);
  const todayMs = new Date(`${todayYmd}T00:00:00Z`).getTime();
  return Array.from({ length: 7 }, (_, i) => {
    if (i > todayIndex) return false;
    return active.has(new Date(todayMs - (todayIndex - i) * 86_400_000).toISOString().slice(0, 10));
  });
}

export function StreakCard({
  currentStreak,
  longestStreak,
  hasStreakToday,
  last7Days,
  className,
}: StreakCardProps) {
  const todayYmd = vnTodayYmd();
  const todayIndex = weekdayIndex(todayYmd);
  const flags = last7Days ? getWeekActiveFlags(last7Days, todayYmd) : getWeekStreakFlags(currentStreak, hasStreakToday, todayIndex);

  return (
    <Card className={cn("p-4 md:p-5", className)}>
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-streak dark:bg-orange-950 dark:text-streak-light">
          <Flame className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-h2 leading-none tabular-nums text-foreground">
            {currentStreak}
          </p>
          <p className="text-body-sm mt-1 text-muted-foreground">ngày liên tiếp</p>
        </div>
      </div>

      <ul className="mt-4 grid grid-cols-7 gap-1" aria-label="Chuỗi học trong tuần">
        {WEEKDAY_SHORT.map((label, i) => {
          const isToday = i === todayIndex;
          const done = flags[i];
          return (
            <li
              key={label}
              aria-label={`${isToday ? "Hôm nay" : WEEKDAY_LONG[i]}: ${done ? "đã học" : "chưa học"}`}
              title={isToday ? "Hôm nay" : undefined}
              className={cn(
                "mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold",
                done
                  ? "bg-streak text-white dark:bg-orange-500 dark:text-slate-950"
                  : "bg-muted text-muted-foreground",
                isToday && "ring-2 ring-primary ring-offset-2 ring-offset-white dark:ring-offset-slate-900"
              )}
            >
              {label}
            </li>
          );
        })}
      </ul>

      <p className="text-body-sm mt-3 text-muted-foreground">
        {hasStreakToday
          ? `Kỷ lục ${longestStreak} ngày`
          : "Hoàn thành một bài học để giữ chuỗi"}
      </p>
    </Card>
  );
}
