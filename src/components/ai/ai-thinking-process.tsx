"use client";

import { useEffect, useId, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  ChevronRight,
  Circle,
  Clock,
  ListChecks,
  Loader2,
  Minimize2,
  PenLine,
  ShieldCheck,
  Sparkles,
  Square,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  agentDisplayName,
  formatLatencyCompact,
  formatThinkingDuration,
  stepDisplayDetail,
  stepDisplayTitle,
  type ChatThinkingStep,
} from "./chat-thinking";

interface AiThinkingProcessProps {
  steps: ChatThinkingStep[];
  running: boolean;
  status?: "streaming" | "done" | "stopped" | "unavailable" | "error";
  startedAt?: number;
  durationMs?: number;
  hasAnswer?: boolean;
}

function resolveStepIcon(step: ChatThinkingStep): LucideIcon {
  if (step.status === "failed" || step.kind === "error") return AlertTriangle;
  if (step.status === "waiting" || step.kind === "ask_user") return Clock;
  if (step.kind === "todo") return ListChecks;
  if (step.kind === "tool") {
    return step.tool?.endsWith("_agent") ? Bot : Wrench;
  }
  switch (step.phase) {
    case "context":
      return BookOpen;
    case "planning":
      return ListChecks;
    case "drafting":
    case "forced_finish":
      return PenLine;
    case "verifying":
    case "validating":
      return ShieldCheck;
    case "compaction":
      return Minimize2;
    default:
      return Sparkles;
  }
}

function SummaryStatusIcon({
  running,
  failed,
  stopped,
  waiting,
}: {
  running: boolean;
  failed: boolean;
  stopped: boolean;
  waiting: boolean;
}) {
  if (running) {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600" aria-hidden="true" />;
  }
  if (failed) {
    return <X className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />;
  }
  if (stopped) {
    return <Square className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />;
  }
  if (waiting) {
    return <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />;
  }
  return <Check className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />;
}

function TimelineRow({ step, isLast }: { step: ChatThinkingStep; isLast: boolean }) {
  const Icon = resolveStepIcon(step);
  const isRunning = step.status === "running";
  const isFailed = step.status === "failed";
  const isWaiting = step.status === "waiting";
  const isSubagentStep = Boolean(step.agent);
  const latency = formatLatencyCompact(step.latencyMs);

  return (
    <li
      className={cn(
        "relative grid grid-cols-[20px_minmax(0,1fr)] gap-x-2.5",
        !isLast && "pb-3",
        isSubagentStep && "pl-2"
      )}
      data-thinking-step={step.kind}
      data-thinking-status={step.status}
    >
      {/* Vertical rail + circular status node (modeled on AIZ ThinkingTimelineRowFrame.vue) */}
      <div className="relative flex flex-col items-center">
        {!isLast && (
          <span
            aria-hidden="true"
            className="absolute top-5 bottom-0 left-1/2 w-px -translate-x-1/2 bg-border"
          />
        )}
        <span
          aria-hidden="true"
          className={cn(
            "relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
            isRunning && "border-blue-200 bg-blue-50 text-blue-600",
            isFailed && "border-red-200 bg-red-50 text-red-600",
            isWaiting && "border-amber-200 bg-amber-50 text-amber-600",
            !isRunning && !isFailed && !isWaiting && "border-border bg-muted/50 text-muted-foreground"
          )}
        >
          {isRunning ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : isFailed ? (
            <X className="h-3 w-3" />
          ) : (
            <Icon className="h-3 w-3" />
          )}
        </span>
      </div>

      {/* Step copy + subtle AIZ chips + inline todo list */}
      <div className="min-w-0 pt-0.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs leading-5">
          <span
            className={cn(
              isRunning ? "font-medium text-foreground" : "font-normal text-foreground",
              isFailed && "font-medium text-red-700"
            )}
          >
            {stepDisplayTitle(step)}
          </span>

          {step.agent && (
            <span className="inline-flex items-center gap-1 rounded-md border border-blue-200/80 bg-blue-50 px-1.5 py-0 text-[11px] font-medium text-blue-700">
              <Bot className="h-2.5 w-2.5" aria-hidden="true" />
              {agentDisplayName(step.agent)}
            </span>
          )}

          {isRunning ? (
            <span className="inline-flex items-center rounded-full bg-blue-50 px-1.5 py-0 text-[10px] font-medium text-blue-600">
              Đang chạy…
            </span>
          ) : isFailed ? (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-red-50 px-1.5 py-0 text-[10px] font-medium text-red-600">
              <X className="h-2.5 w-2.5" aria-hidden="true" />
              Lỗi
            </span>
          ) : latency ? (
            <span className="text-[11px] tabular-nums text-muted-foreground">{latency}</span>
          ) : null}
        </div>

        {stepDisplayDetail(step) && (
          <p className="mt-0.5 break-words text-[11px] leading-relaxed text-muted-foreground">
            {stepDisplayDetail(step)}
          </p>
        )}

        {step.kind === "todo" && step.todos && step.todos.length > 0 && (
          <ul className="mt-1.5 space-y-1 rounded-lg border border-border bg-muted/50 p-2">
            {step.todos.map((todo, idx) => {
              const done = todo.status === "completed";
              const active = todo.status === "in_progress";
              return (
                <li
                  key={todo.id || `${idx}-${todo.content}`}
                  className="flex items-start gap-1.5 text-[11px] leading-snug"
                >
                  {done ? (
                    <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : active ? (
                    <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-blue-600" aria-hidden="true" />
                  ) : (
                    <Circle className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                  )}
                  <span className={cn(done ? "text-muted-foreground line-through" : "text-foreground")}>
                    {todo.content}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </li>
  );
}

/**
 * Tiến trình suy nghĩ theo phong cách AIZ (`AgentThinkingSummary.vue` + `ThinkingTimelineRowFrame.vue`):
 * - Thanh tóm tắt tinh gọn không viền nặng phía trên câu trả lời AI (màu slate nhẹ, icon trạng thái + chevron).
 * - Khi đang chạy: tự mở timeline dọc trên nền thẻ trắng sạch, cập nhật từng bước + đồng hồ giây realtime.
 * - Khi trả lời xong: tự thu gọn thành một dòng gọn gàng "Đã suy nghĩ trong X giây · N bước", bấm để xem lại.
 */
export function AiThinkingProcess({
  steps,
  running,
  status = "done",
  startedAt,
  durationMs,
  hasAnswer = false,
}: AiThinkingProcessProps) {
  const panelId = useId();
  const [manualExpanded, setManualExpanded] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (running) {
      setManualExpanded(null);
      setNow(Date.now());
    }
  }, [running]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [running]);

  if (!running && steps.length === 0) return null;

  const isExpanded = manualExpanded ?? (running || !hasAnswer);
  // Chỉ coi là "dừng lại" khi cả lượt trả lời hỏng. Một bước công cụ lỗi mà AI vẫn trả lời xong (status "done") thì
  // bước đó tự hiện dấu lỗi trong timeline, còn dòng tóm tắt vẫn là "Đã suy nghĩ…".
  const failed =
    !running &&
    (status === "error" || status === "unavailable" || (status !== "done" && steps.some((s) => s.status === "failed")));
  const stopped = !running && status === "stopped";
  const waiting = !running && steps.some((s) => s.status === "waiting");

  const activeStep = [...steps].reverse().find((s) => s.status === "running") ?? steps[steps.length - 1];
  const toolCount = steps.filter((s) => s.kind === "tool").length;
  const elapsedMs = running && startedAt ? Math.max(0, now - startedAt) : (durationMs ?? 0);
  const formattedDuration = formatThinkingDuration(elapsedMs);

  const heading = running
    ? (activeStep && stepDisplayTitle(activeStep)) || "Đang suy nghĩ…"
    : stopped
      ? "Đã dừng khi đang suy nghĩ"
      : failed
        ? "Dừng lại khi đang xử lý"
        : waiting
          ? "Đang chờ bạn trả lời thêm"
          : formattedDuration
            ? `Đã suy nghĩ trong ${formattedDuration}`
            : "Đã hoàn tất suy nghĩ";

  const metaParts: string[] = [];
  if (running && elapsedMs >= 200) {
    metaParts.push(`${(elapsedMs / 1000).toFixed(1)}s`);
  }
  if (steps.length > 0) {
    metaParts.push(`${steps.length} bước`);
  }
  if (toolCount > 0) {
    metaParts.push(`${toolCount} công cụ`);
  }

  return (
    <div
      data-testid="ai-thinking-process"
      data-thinking-active={running ? "true" : "false"}
      className="mb-2.5 min-w-0 max-w-full"
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={panelId}
        onClick={() => setManualExpanded(!isExpanded)}
        className="group inline-flex min-h-[24px] max-w-full items-center gap-1.5 rounded-md py-0.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <SummaryStatusIcon running={running} failed={failed} stopped={stopped} waiting={waiting} />

        <span
          className={cn(
            "truncate font-normal",
            running ? "animate-pulse font-medium text-muted-foreground" : "text-muted-foreground group-hover:text-foreground"
          )}
        >
          {heading}
        </span>

        {metaParts.length > 0 && (
          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
            · {metaParts.join(" · ")}
          </span>
        )}

        <ChevronRight
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:text-foreground",
            isExpanded && "rotate-90"
          )}
          aria-hidden="true"
        />
      </button>

      {isExpanded && (
        <div
          id={panelId}
          className="mt-2 rounded-xl border border-border bg-card px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          {steps.length === 0 ? (
            <div className="grid grid-cols-[20px_minmax(0,1fr)] items-center gap-x-2.5 text-xs text-muted-foreground">
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-blue-600">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              </span>
              <span>Đang kết nối trợ lý AI và chuẩn bị ngữ cảnh…</span>
            </div>
          ) : (
            <ol aria-label="Tiến trình suy nghĩ của AI" className="m-0 list-none p-0">
              {steps.map((step, index) => (
                <TimelineRow key={step.id} step={step} isLast={index === steps.length - 1} />
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
