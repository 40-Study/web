"use client";
import { useMemo } from "react";
import { AiThinkingPhases } from "@/components/ai/ai-thinking-phases";
import { phasesFromStudioSteps, studioStepDetail, studioStepTitle } from "@/components/ai/thinking-phases";
import type { ThinkingStep } from "@/lib/open-design/project";

export { studioStepDetail as stepDetail, studioStepTitle as stepTitle };

/**
 * Các pha suy luận của agent Studio, cùng giao diện với chat AI toàn cục. Đang chạy: pha hiện tại mở, đồng hồ giây;
 * xong: thu gọn, bấm từng pha để xem lại.
 */
export function ThinkingTimeline({
  steps,
  running = false,
  startedAt,
  durationMs,
}: {
  steps: ThinkingStep[];
  running?: boolean;
  startedAt?: number;
  durationMs?: number;
}) {
  const failed = steps.some((s) => s.event_type === "error") && !running;
  const phases = useMemo(
    () => phasesFromStudioSteps(steps.filter((s) => s.event_type !== "reasoning" || s.text || s.status === "running")),
    [steps]
  );
  return (
    <AiThinkingPhases
      phases={phases}
      running={running}
      status={failed ? "error" : "done"}
      startedAt={startedAt}
      durationMs={durationMs}
    />
  );
}
