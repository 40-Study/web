"use client";

import { CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMyLearningStreak } from "@/hooks/queries/use-student-insights";
import { cn } from "@/lib/utils";

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

const ACTIVITY_LABEL: Record<string, string> = {
  lesson_progress: "học bài",
  learning_session: "xem video bài học",
  submission: "nộp bài tập",
  live_session_join: "vào buổi học live",
  class_attendance: "có mặt ở buổi học",
};

/** Câu giải thích "ngày được tính" dựng từ `activities` của backend; mã lạ bỏ qua, rỗng thì dùng câu mặc định. */
export function activitiesSentence(activities: string[] | undefined): string {
  const labels = [...new Set((activities ?? []).map((a) => ACTIVITY_LABEL[a]).filter(Boolean))];
  if (labels.length === 0) return "Một ngày được tính khi học bài, nộp bài tập hoặc tham gia buổi học.";
  const text = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} hoặc ${labels[labels.length - 1]}`;
  return `Một ngày được tính khi bạn ${text}.`;
}

/** Tách với chuỗi gamification (/gamification/streak/me, có thẻ đóng băng mua bằng xu). */
const DIFFERS_NOTE = "Khác “Chuỗi ngày học” ở trang Xu (chỉ tính bài hoàn thành, có thẻ đóng băng): chuỗi học tính mọi hoạt động học.";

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
  const title = data.at_risk ? `Học 1 bài hôm nay để giữ chuỗi học ${streak} ngày. ${DIFFERS_NOTE}` : `Chuỗi học. ${DIFFERS_NOTE}`;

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
          title={title}
        >
          <CalendarCheck className="h-4 w-4" aria-hidden="true" />
          {streak > 0 && <span aria-hidden="true">{streak}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 text-[13px]" aria-label="Chuỗi học">
        {streak === 0 ? (
          <p className="font-semibold">Học 1 bài hôm nay để bắt đầu chuỗi học</p>
        ) : (
          <p>
            <b>Chuỗi học {streak} ngày</b> <span className="text-muted-foreground">· dài nhất {data.longest_streak}</span>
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
        <p className="mt-2.5 text-xs text-muted-foreground">{activitiesSentence(data.activities)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{DIFFERS_NOTE}</p>
      </PopoverContent>
    </Popover>
  );
}
