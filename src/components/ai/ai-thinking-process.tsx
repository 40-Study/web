"use client";

import { useMemo } from "react";
import { AiThinkingPhases, type ThinkingTurnStatus } from "./ai-thinking-phases";
import type { ChatThinkingStep } from "./chat-thinking";
import { phasesFromChatSteps } from "./thinking-phases";

interface AiThinkingProcessProps {
  steps: ChatThinkingStep[];
  running: boolean;
  status?: ThinkingTurnStatus;
  startedAt?: number;
  durationMs?: number;
  hasAnswer?: boolean;
}

/** Phần suy luận của một câu trả lời chat: bước SSE thật gom thành các pha thu gọn được (xem `thinking-phases`). */
export function AiThinkingProcess({ steps, running, status = "done", startedAt, durationMs }: AiThinkingProcessProps) {
  const phases = useMemo(() => phasesFromChatSteps(steps), [steps]);
  return <AiThinkingPhases phases={phases} running={running} status={status} startedAt={startedAt} durationMs={durationMs} />;
}
