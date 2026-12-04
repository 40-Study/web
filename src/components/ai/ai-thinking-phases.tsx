"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown, Clock, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatThinkingDuration } from "./chat-thinking";
import { AiThinkingStepRow } from "./ai-thinking-step-row";
import { activePhaseKind, phaseLabel, type PhaseKind, type ThinkingPhase } from "./thinking-phases";

/** Chữ có vệt sáng chạy ngang khi AI đang làm việc; tắt chuyển động nếu người dùng chọn giảm chuyển động. */
export const SHIMMER_TEXT =
  "bg-[linear-gradient(90deg,hsl(var(--muted-foreground))_35%,hsl(var(--foreground))_50%,hsl(var(--muted-foreground))_65%)] bg-[length:200%_100%] bg-clip-text text-transparent animate-shimmer motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-muted-foreground";

export type ThinkingTurnStatus = "streaming" | "done" | "stopped" | "unavailable" | "error";

interface Props {
  phases: ThinkingPhase[];
  /** Lượt còn đang suy luận (chưa có câu trả lời). */
  running: boolean;
  status?: ThinkingTurnStatus;
  startedAt?: number;
  /** Tổng thời gian của lượt (ms), dùng khi backend không báo độ trễ từng bước. */
  durationMs?: number;
}

function useElapsed(running: boolean, startedAt?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return running && startedAt ? Math.max(0, now - startedAt) : 0;
}

function PhaseHeader({
  label,
  running,
  meta,
  expanded,
  panelId,
  onToggle,
}: {
  label: string;
  running: boolean;
  meta?: string;
  expanded: boolean;
  panelId: string;
  onToggle: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      aria-expanded={expanded}
      aria-controls={expanded ? panelId : undefined}
      onClick={onToggle}
      className="group h-auto min-h-6 max-w-full justify-start gap-1 rounded-md px-0 py-0.5 text-left text-[13px] font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
    >
      <span className={cn("truncate", running && SHIMMER_TEXT)}>{label}</span>
      {meta && <span className="shrink-0 text-xs tabular-nums">{meta}</span>}
      <ChevronDown
        className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-150", expanded && "rotate-180")}
        aria-hidden="true"
      />
    </Button>
  );
}

/**
 * Các pha suy luận của một lượt trả lời, dùng chung cho chat toàn cục, /ai-chat và Studio. Khi đang chạy chỉ pha hiện
 * tại mở, các pha trước tự thu gọn; khi xong tất cả thu gọn và người dùng mở lại từng pha. Không có bước nào từ backend
 * thì chỉ hiện "Đang suy luận…" rồi "Đã suy luận trong Ns" theo giờ phía client.
 */
export function AiThinkingPhases({ phases, running, status = "done", startedAt, durationMs }: Props) {
  const baseId = useId();
  const [manual, setManual] = useState<Partial<Record<PhaseKind, boolean>>>({});
  const elapsedMs = useElapsed(running, startedAt);
  useEffect(() => {
    if (running) setManual({});
  }, [running]);

  const stopped = !running && status === "stopped";
  const failed = !running && (status === "error" || status === "unavailable");
  const waiting = !running && phases.some((p) => p.steps.some((s) => s.status === "waiting"));
  const total = durationMs ?? 0;
  const note = stopped
    ? { text: "Đã dừng khi đang suy luận", Icon: Square }
    : failed
      ? { text: "Dừng lại khi đang xử lý", Icon: X }
      : waiting
        ? { text: "Đang chờ bạn trả lời thêm", Icon: Clock }
        : null;

  if (phases.length === 0) {
    if (running) {
      const seconds = formatThinkingDuration(elapsedMs);
      return (
        <p data-testid="ai-thinking-process" data-thinking-active="true" className="mb-2 text-[13px]">
          <span className={SHIMMER_TEXT}>Đang suy luận…</span>
          {seconds && <span className="ml-1 text-xs tabular-nums text-muted-foreground">{seconds}</span>}
        </p>
      );
    }
    const text = note?.text ?? (total >= 1000 ? `Đã suy luận trong ${formatThinkingDuration(total)}` : "");
    return text ? (
      <p data-testid="ai-thinking-process" data-thinking-active="false" className="mb-2 text-[13px] text-muted-foreground">
        {text}
      </p>
    ) : null;
  }

  const active = running ? activePhaseKind(phases) : null;
  // Đang chờ mô hình trả lời mà không có bước nào đang chạy: vẫn báo tiến trình sống bằng một dòng trạng thái.
  const idleWhileRunning = running && !phases.some((p) => p.running);
  return (
    <div
      data-testid="ai-thinking-process"
      data-thinking-active={running ? "true" : "false"}
      className="mb-2 flex min-w-0 max-w-full flex-col gap-0.5"
    >
      {note && (
        <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <note.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {note.text}
        </p>
      )}
      {phases.map((phase) => {
        const expanded = manual[phase.kind] ?? (running && phase.kind === active);
        const panelId = `${baseId}-${phase.kind}`;
        const label = phaseLabel(phase, { fallbackMs: total, onlyPhase: phases.length === 1 });
        const meta = phase.running && running && elapsedMs >= 1000 ? formatThinkingDuration(elapsedMs) : undefined;
        return (
          <div key={phase.kind} data-thinking-phase={phase.kind} className="min-w-0">
            <PhaseHeader
              label={label}
              running={phase.running && running}
              meta={meta}
              expanded={expanded}
              panelId={panelId}
              onToggle={() => setManual((prev) => ({ ...prev, [phase.kind]: !expanded }))}
            />
            {expanded && (
              <ol id={panelId} aria-label={label} className="m-0 mb-1 mt-1.5 list-none p-0 pl-0.5">
                {phase.steps.map((step, i) => (
                  <AiThinkingStepRow key={step.id} step={step} last={i === phase.steps.length - 1} />
                ))}
              </ol>
            )}
          </div>
        );
      })}
      {idleWhileRunning && (
        <p className="flex items-baseline gap-1.5 py-0.5 text-[13px]">
          <span className={SHIMMER_TEXT}>Đang suy luận…</span>
          {elapsedMs >= 1000 && (
            <span className="text-xs tabular-nums text-muted-foreground">{formatThinkingDuration(elapsedMs)}</span>
          )}
        </p>
      )}
    </div>
  );
}
