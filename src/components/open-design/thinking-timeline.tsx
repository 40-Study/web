"use client";
import { useMemo } from "react";
import { AiThinkingPhases } from "@/components/ai/ai-thinking-phases";
import { AiThinkingSummary } from "@/components/ai/ai-thinking-summary";
import { phasesFromStudioSteps, studioStepDetail, studioStepTitle } from "@/components/ai/thinking-phases";
import type { ThinkingStep } from "@/lib/open-design/project";

export { studioStepDetail as stepDetail, studioStepTitle as stepTitle };

/**
 * Suy luận của agent Studio. Đang chạy: các pha như chat AI toàn cục (pha hiện tại mở, đồng hồ giây); xong: một dòng
 * tóm tắt, bấm để xem lại từng bước.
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
  if (!running && !failed && phases.length > 0) return <AiThinkingSummary phases={phases} durationMs={durationMs} />;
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
