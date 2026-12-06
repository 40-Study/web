"use client";

import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AiThinkingStepRow } from "./ai-thinking-step-row";
import { phaseLabel, type PhaseKind, type ThinkingPhase } from "./thinking-phases";

const ORDER: PhaseKind[] = ["reasoning", "sources", "plan", "draft", "verify"];

/**
 * Một dòng gọn cho lượt đã xong, kiểu "Đã suy luận trong 25 giây · kiểm tra 1 nguồn dữ liệu": nhãn các pha nối bằng
 * dấu chấm giữa, các nhãn sau chữ "Đã" đầu bị bỏ và viết thường. Rỗng khi không có pha nào.
 */
export function thinkingSummaryLabel(phases: ThinkingPhase[], durationMs?: number): string {
  const sorted = [...phases].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  return sorted
    .map((phase, i) => {
      const label = phaseLabel(phase, { fallbackMs: durationMs });
      if (i === 0) return label;
      return (label.startsWith("Đã ") ? label.slice(3) : label).replace(/^./u, (c) => c.toLocaleLowerCase("vi"));
    })
    .join(" · ");
}

/**
 * Tóm tắt suy luận của một lượt đã xong dưới dạng một dòng; bấm mở ra từng bước của mọi pha. Lượt còn chạy dùng
 * AiThinkingPhases (từng pha, có đồng hồ giây).
 */
export function AiThinkingSummary({ phases, durationMs }: { phases: ThinkingPhase[]; durationMs?: number }) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  const label = thinkingSummaryLabel(phases, durationMs);
  if (!label) return null;
  return (
    <div data-testid="ai-thinking-process" data-thinking-active="false" className="mb-2 min-w-0 max-w-full">
      <Button
        type="button"
        variant="ghost"
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        onClick={() => setExpanded(!expanded)}
        className="h-auto min-h-6 max-w-full justify-start gap-1 rounded-md px-0 py-0.5 text-left text-[13px] font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
      >
        <span className="truncate">{label}</span>
        <ChevronRight className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-150", expanded && "rotate-90")} aria-hidden="true" />
      </Button>
      {expanded && (
        <div id={panelId} className="mt-1.5 space-y-2">
          {phases.map((phase) => (
            <ol key={phase.kind} aria-label={phaseLabel(phase, { fallbackMs: durationMs })} className="m-0 list-none p-0 pl-0.5">
              {phase.steps.map((step, i) => (
                <AiThinkingStepRow key={step.id} step={step} last={i === phase.steps.length - 1} />
              ))}
            </ol>
          ))}
        </div>
      )}
    </div>
  );
}
