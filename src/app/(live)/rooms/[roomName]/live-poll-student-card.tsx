"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LivePollBars } from "@/components/livestream/live-poll-bars";
import { cn } from "@/lib/utils";
import type { LivePoll } from "@/services/live-poll.service";

interface LivePollStudentCardProps {
  polls: readonly LivePoll[];
  votingId: string | null;
  onVote: (pollId: string, optionIndex: number) => void;
}

/**
 * Câu hỏi nhanh cho học sinh: thẻ nổi ở góc dưới, không chặn video hay bảng. Nút chọn cao 48px để chạm được trên điện thoại.
 * Chọn rồi vẫn đổi được cho tới khi giáo viên đóng, kể cả sau khi giáo viên công bố (biểu đồ hiện cùng các nút). Đóng thì
 * thẻ chỉ còn biểu đồ.
 * Câu đã đóng chỉ hiện nếu học sinh đã thấy nó mở trong phiên này (vào muộn không bị dội lại câu cũ).
 */
export function LivePollStudentCard({ polls, votingId, onVote }: LivePollStudentCardProps) {
  const [seenOpen, setSeenOpen] = useState<ReadonlySet<string>>(new Set());
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  // Ghi nhận câu đã thấy mở ngay trong lúc render (React dựng lại tức thì, không đụng ref).
  const newlySeen = polls.filter((p) => p.status === "open" && !seenOpen.has(p.id));
  if (newlySeen.length > 0) setSeenOpen(new Set([...seenOpen, ...newlySeen.map((p) => p.id)]));
  const poll = [...polls].reverse().find((p) => !dismissed.has(p.id) && (p.status === "open" || (p.results_visible && seenOpen.has(p.id))));
  if (!poll) return null;

  const open = poll.status === "open";
  const showChart = poll.results_visible && !!poll.results;
  return (
    <section
      aria-label="Câu hỏi nhanh"
      data-testid="poll-student-card"
      className="fixed bottom-24 right-4 z-[190] w-[min(380px,calc(100vw-2rem))] space-y-3 rounded-2xl border bg-card p-4 text-card-foreground shadow-2xl max-sm:inset-x-4 max-sm:right-auto max-sm:w-auto"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-primary">{poll.kind === "understanding" ? "Kiểm tra mức hiểu bài" : "Câu hỏi nhanh"}</p>
          <p className="mt-0.5 break-words font-semibold">{poll.question}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          aria-label="Ẩn câu hỏi"
          title="Ẩn câu hỏi"
          onClick={() => setDismissed((prev) => new Set(prev).add(poll.id))}
        >
          <X size={16} aria-hidden="true" />
        </Button>
      </div>
      {(open || !showChart) && (
        <div className="grid gap-2" role="group" aria-label="Các lựa chọn">
          {poll.options.map((label, i) => {
            const chosen = poll.my_option === i;
            return (
              <Button
                key={i}
                type="button"
                variant={chosen ? "default" : "outline"}
                aria-pressed={chosen}
                disabled={!open || votingId === poll.id}
                onClick={() => onVote(poll.id, i)}
                className={cn("h-12 justify-start whitespace-normal px-4 text-left text-base", chosen && "ring-2 ring-primary/40")}
              >
                {chosen && <Check size={18} aria-hidden="true" />}
                {label}
              </Button>
            );
          })}
        </div>
      )}
      {showChart && <LivePollBars poll={poll} mine={poll.my_option} />}
      <p className="text-xs text-muted-foreground" role="status">
        {!open
          ? "Giáo viên đã đóng câu hỏi."
          : poll.my_option !== null && poll.my_option !== undefined
            ? `Đã chọn: ${poll.options[poll.my_option] ?? ""}. Bạn có thể đổi cho tới khi giáo viên đóng.`
            : "Chọn một đáp án."}
      </p>
    </section>
  );
}
