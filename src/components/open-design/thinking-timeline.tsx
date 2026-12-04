"use client";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  BookmarkPlus,
  Brain,
  Check,
  ChevronDown,
  FileCheck2,
  FolderTree,
  Loader2,
  PenLine,
  ShieldCheck,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ThinkingStep } from "@/lib/open-design/project";
import { formatDuration } from "@/lib/open-design/thinking";

function stepIcon(step: ThinkingStep): LucideIcon {
  if (step.event_type === "error") return AlertTriangle;
  if (step.event_type === "reasoning") return Brain;
  if (step.event_type === "artifact") return FileCheck2;
  if (step.event_type === "save_suggestion") return BookmarkPlus;
  switch (step.tool) {
    case "list_teaching_context":
      return FolderTree;
    case "read_lesson":
      return BookOpen;
    case "suggest_save_location":
      return BookmarkPlus;
    case "submit_artifact":
      return ShieldCheck;
  }
  if (step.phase === "drafting") return PenLine;
  return Sparkles;
}

/**
 * Tên bước hiện cho giáo viên: không bao giờ là tên kỹ thuật của công cụ. Lịch sử cũ còn lưu tiêu đề dạng
 * "Dùng công cụ get_course_outline" hoặc không có tiêu đề; các bước đó hiện câu chung.
 */
export function stepTitle(step: Pick<ThinkingStep, "title">) {
  const title = (step.title ?? "").trim();
  return !title || /^Dùng công cụ(\s|$)/.test(title) || /^[a-z0-9]+(_[a-z0-9]+)+$/.test(title)
    ? "Đang xử lý"
    : title;
}

/** Chi tiết của bước; mã nội bộ của engine còn lưu trong lịch sử cũ ("max_correction_turns") thì không hiện. */
export function stepDetail(step: Pick<ThinkingStep, "detail">) {
  const detail = (step.detail ?? "").trim();
  return /^[a-z0-9]+([_,][a-z0-9]+)+$/.test(detail) ? "" : detail;
}

const THINK_CHIP =
  "inline-flex shrink-0 items-center gap-0.5 rounded-full border px-1.5 text-xs font-medium text-muted-foreground";

function latency(ms?: number) {
  if (!ms) return "";
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function ReasoningText({ text, running }: { text: string; running: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (running && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [text, running]);
  return (
    <div
      ref={ref}
      className={cn(
        "mt-1.5 max-h-44 overflow-auto whitespace-pre-wrap border-l-2 border-border py-0.5 pl-2.5 text-xs leading-relaxed text-muted-foreground",
        running && "max-h-32"
      )}
    >
      {text}
    </div>
  );
}

function StepRow({ step, last }: { step: ThinkingStep; last: boolean }) {
  const Icon = stepIcon(step);
  const running = step.status === "running";
  const failed = step.status === "failed";
  const [open, setOpen] = useState(false);
  const progress = step.detail?.match(/(\d+)\/(\d+)/);
  return (
    <li className="relative flex gap-2.5 pt-2.5" data-status={step.status}>
      {!last && <span className="absolute -bottom-2.5 left-2.5 top-8 w-px bg-border" aria-hidden />}
      <span
        className={cn(
          "relative z-[1] grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border bg-muted text-muted-foreground",
          running && "border-primary/40 bg-primary/10 text-primary",
          failed && "border-amber-400/60 bg-amber-400/15 text-amber-700 dark:text-amber-300"
        )}
        aria-hidden
      >
        {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Icon className="h-3 w-3" />}
      </span>
      <div className="min-w-0 flex-1 pt-px">
        <div className="flex items-center gap-1.5 text-sm font-medium leading-snug">
          <span className="min-w-0 break-words">{stepTitle(step)}</span>
          {failed && (
            <span className={cn(THINK_CHIP, "border-amber-400/50 bg-amber-400/10 text-amber-700 dark:text-amber-300")}>
              <X className="h-2.5 w-2.5" />
              {step.tool === "submit_artifact" ? "Cần sửa" : "Lỗi"}
            </span>
          )}
          {!running && !failed && step.event_type === "tool" && (
            <span className={THINK_CHIP}>
              <Check className="h-2.5 w-2.5" />
              {latency(step.latency_ms) || "Xong"}
            </span>
          )}
        </div>
        {stepDetail(step) && <p className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">{stepDetail(step)}</p>}
        {running && step.phase === "drafting" && progress && (
          <span className="mt-1.5 block h-1 max-w-60 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span
              className="block h-full rounded-full bg-primary transition-[width] duration-300"
              style={{
                width: `${Math.min(100, (Number(progress[1]) / Math.max(1, Number(progress[2]))) * 100)}%`,
              }}
            />
          </span>
        )}
        {step.event_type === "reasoning" && step.text && (
          <ReasoningText text={step.text} running={running} />
        )}
        {step.output && step.event_type === "tool" && (
          <>
            <Button
              type="button"
              variant="link"
              className="mt-1 h-auto p-0 text-xs"
              onClick={() => setOpen(!open)}
            >
              {open ? "Ẩn kết quả" : "Xem kết quả tool"}
            </Button>
            {open && (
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

/**
 * Timeline suy nghĩ của agent. Khi đang chạy: mở, có đồng hồ; khi xong: thu gọn thành
 * "Đã suy nghĩ trong … · n bước", bấm để xem lại (giống ThinkingProcess của AIZ).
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
  const [expanded, setExpanded] = useState(running);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (running) setExpanded(true);
  }, [running]);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  const visible = steps.filter(
    (s) => s.event_type !== "reasoning" || s.text || s.status === "running"
  );
  const toolCount = steps.filter((s) => s.event_type === "tool").length;
  const failed = steps.some((s) => s.event_type === "error");
  const current = [...visible].reverse().find((s) => s.status === "running");
  const elapsed = running && startedAt ? now - startedAt : (durationMs ?? 0);
  if (!running && !visible.length) return null;
  return (
    <div
      className={cn(
        "my-2 overflow-hidden rounded-xl border bg-card",
        running && "border-primary/35 ring-4 ring-primary/5"
      )}
    >
      <Button
        type="button"
        variant="ghost"
        className="h-auto w-full justify-start gap-2 rounded-none px-3 py-2.5 text-left text-sm font-normal text-foreground hover:bg-muted/60 focus-visible:ring-inset focus-visible:ring-offset-0"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {running ? (
          <span className="h-2.5 w-2.5 shrink-0 animate-pulse motion-reduce:animate-none rounded-full bg-primary" />
        ) : failed ? (
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
        ) : (
          <Brain className="h-3.5 w-3.5" />
        )}
        <span className={cn("min-w-0 truncate font-semibold", running && "animate-pulse motion-reduce:animate-none")}>
          {running
            ? current?.title
              ? stepTitle(current)
              : "Đang suy nghĩ"
            : failed
              ? "Dừng lại khi đang xử lý"
              : `Đã suy nghĩ${elapsed ? ` trong ${formatDuration(elapsed)}` : ""}`}
        </span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          {running && elapsed ? `${Math.floor(elapsed / 1000)}s · ` : ""}
          {visible.length} bước{toolCount ? ` · ${toolCount} công cụ` : ""}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-180"
          )}
        />
      </Button>
      {expanded && (
        <ol className="list-none border-t px-3 pb-3 pt-1">
          {visible.length === 0 && (
            <li className="relative flex gap-2.5 pt-2.5" data-status="running">
              <span className="relative z-[1] grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border border-primary/40 bg-primary/10 text-primary">
                <Loader2 className="h-3 w-3 animate-spin" />
              </span>
              <div className="min-w-0 flex-1 pt-px">
                <div className="flex items-center gap-1.5 text-sm font-medium leading-snug">
                  <span>Đang kết nối AI…</span>
                </div>
              </div>
            </li>
          )}
          {visible.map((step, i) => (
            <StepRow key={step.event_id} step={step} last={i === visible.length - 1} />
          ))}
        </ol>
      )}
    </div>
  );
}
