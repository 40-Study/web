"use client";

/**
 * Chỗ hiển thị phiên học dưới video (G3): đang có phiên → nút "Kết thúc phiên"; đã kết thúc và có
 * kết quả → thẻ phản hồi. Tracker tắt (API chưa có) → không hiện gì, player vẫn chạy bình thường.
 */

import { useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { UseEngagementTrackerResult } from "@/hooks/use-engagement-tracker";
import { SessionFeedbackCard } from "./session-feedback-card";

interface LessonSessionFeedbackProps {
  tracker: Pick<UseEngagementTrackerResult, "feedback" | "dismissFeedback" | "endSession" | "isActive">;
  /** Tua tới đoạn gợi ý xem lại (và phát tiếp). */
  onRewatch: (seconds: number) => void;
}

export function LessonSessionFeedback({ tracker, onRewatch }: LessonSessionFeedbackProps) {
  const [ending, setEnding] = useState(false);

  if (tracker.feedback) {
    return <SessionFeedbackCard feedback={tracker.feedback} onSeek={onRewatch} onDismiss={tracker.dismissFeedback} />;
  }
  if (!tracker.isActive) return null;

  const handleEnd = async () => {
    setEnding(true);
    try {
      const result = await tracker.endSession();
      if (!result) toast.info("Chưa lấy được phản hồi cho phiên học này.");
    } finally {
      setEnding(false);
    }
  };

  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={handleEnd}
        disabled={ending}
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
      >
        {ending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Flag className="h-3.5 w-3.5" aria-hidden="true" />}
        Kết thúc phiên &amp; xem phản hồi
      </button>
    </div>
  );
}
