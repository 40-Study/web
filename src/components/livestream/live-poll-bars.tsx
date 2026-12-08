import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { pollBars } from "@/lib/live-poll";
import type { LivePoll } from "@/services/live-poll.service";

/**
 * Biểu đồ thanh ngang của một câu hỏi nhanh (CSS thuần, không thư viện): mỗi lựa chọn một thanh, kèm số phiếu và phần
 * trăm. Dùng chung cho phòng học (giáo viên, học viên) và báo cáo sau buổi.
 */
export function LivePollBars({ poll, mine }: { poll: Pick<LivePoll, "options" | "results">; mine?: number | null }) {
  const bars = pollBars(poll.options, poll.results);
  return (
    <ul className="space-y-2" data-testid="poll-bars">
      {bars.map((bar, i) => (
        <li key={i} data-testid="poll-bar">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-1.5">
              {bar.isCorrect && <Check className="size-4 shrink-0 text-success" aria-label="Đáp án đúng" />}
              <span className="truncate" title={bar.label}>
                {bar.label}
              </span>
              {mine === i && <span className="shrink-0 text-xs text-muted-foreground">(bạn chọn)</span>}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {bar.count} · {bar.percent}%
            </span>
          </div>
          <div className="mt-1 h-3 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div
              className={cn("h-full rounded-full transition-[width] duration-500", bar.isCorrect ? "bg-success" : "bg-primary")}
              style={{ width: `${bar.percent}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
