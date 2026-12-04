"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  BookmarkPlus,
  Bot,
  Brain,
  Check,
  Circle,
  Clock,
  FileCheck2,
  ListChecks,
  Loader2,
  Minimize2,
  PenLine,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatLatencyCompact } from "./chat-thinking";
import type { PhaseStep, PhaseStepIcon } from "./thinking-phases";

const ICONS: Record<PhaseStepIcon, LucideIcon> = {
  reason: Brain,
  tool: Search,
  agent: Bot,
  context: BookOpen,
  todo: ListChecks,
  draft: PenLine,
  verify: ShieldCheck,
  artifact: FileCheck2,
  save: BookmarkPlus,
  compact: Minimize2,
  error: AlertTriangle,
  wait: Clock,
};

function StepTodos({ todos }: { todos: NonNullable<PhaseStep["todos"]> }) {
  return (
    <ul className="mt-1 space-y-1">
      {todos.map((todo, idx) => {
        const done = todo.status === "completed";
        const active = todo.status === "in_progress";
        return (
          <li key={todo.id || `${idx}-${todo.content}`} className="flex items-start gap-1.5 text-xs leading-snug">
            {done ? (
              <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : active ? (
              <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <Circle className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground/60" aria-hidden="true" />
            )}
            <span className={cn(done ? "text-muted-foreground line-through" : "text-foreground")}>{todo.content}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Một bước trong pha: nút tròn trên đường kẻ dọc, tiêu đề một dòng, dòng chi tiết mờ bên dưới. */
export function AiThinkingStepRow({ step, last }: { step: PhaseStep; last: boolean }) {
  const [showOutput, setShowOutput] = useState(false);
  const Icon = ICONS[step.icon];
  const running = step.status === "running";
  const failed = step.status === "failed" || step.icon === "error";
  const waiting = step.status === "waiting";
  // Độ trễ dưới 100ms chỉ là nhiễu, không hiện.
  const latency = (step.latencyMs ?? 0) >= 100 ? formatLatencyCompact(step.latencyMs) : "";
  return (
    <li
      className="relative grid grid-cols-[20px_minmax(0,1fr)] gap-x-2.5"
      data-thinking-step={step.icon}
      data-thinking-status={step.status}
    >
      <div className="relative flex flex-col items-center">
        {!last && <span aria-hidden="true" className="absolute bottom-0 left-1/2 top-5 w-px -translate-x-1/2 bg-border" />}
        <span
          aria-hidden="true"
          className={cn(
            "relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-card text-muted-foreground",
            running && "text-primary",
            failed && "text-destructive",
            waiting && "text-amber-600"
          )}
        >
          {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" />}
        </span>
      </div>
      <div className={cn("min-w-0 pt-0.5", !last && "pb-3")}>
        <p
          className={cn(
            "flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-5 text-foreground",
            failed && "text-destructive"
          )}
        >
          <span className="min-w-0 break-words">{step.title}</span>
          {step.repeat && step.repeat > 1 && (
            <span className="text-xs tabular-nums text-muted-foreground">×{step.repeat}</span>
          )}
          {step.agent && <span className="text-xs text-muted-foreground">· {step.agent}</span>}
          {!running && latency && <span className="text-xs tabular-nums text-muted-foreground">{latency}</span>}
          {failed && <span className="text-xs font-medium">Lỗi</span>}
        </p>
        {step.detail && <p className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">{step.detail}</p>}
        {step.todos && step.todos.length > 0 && <StepTodos todos={step.todos} />}
        {step.reasoningText && (
          <div className="mt-1.5 max-h-44 overflow-auto whitespace-pre-wrap border-l-2 border-border py-0.5 pl-2.5 text-xs leading-relaxed text-muted-foreground">
            {step.reasoningText}
          </div>
        )}
        {step.output && (
          <>
            <Button
              type="button"
              variant="link"
              className="mt-1 h-auto p-0 text-xs"
              aria-expanded={showOutput}
              onClick={() => setShowOutput(!showOutput)}
            >
              {showOutput ? "Ẩn kết quả" : "Xem kết quả tool"}
            </Button>
            {showOutput && (
              <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-muted px-2.5 py-2 text-xs leading-relaxed">
                {step.output}
              </pre>
            )}
          </>
        )}
      </div>
    </li>
  );
}
