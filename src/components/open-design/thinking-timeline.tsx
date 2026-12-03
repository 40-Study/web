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
    <div ref={ref} className={cn("od-think-reasoning", running && "od-think-reasoning--live")}>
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
    <li className={cn("od-think-row", last && "od-think-row--last")} data-status={step.status}>
      <span className="od-think-node" aria-hidden>
        {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Icon className="h-3 w-3" />}
      </span>
      <div className="od-think-body">
        <div className="od-think-title">
          <span>{stepTitle(step)}</span>
          {failed && (
            <span className="od-think-chip od-think-chip--failed">
              <X className="h-2.5 w-2.5" />
              {step.tool === "submit_artifact" ? "Cần sửa" : "Lỗi"}
            </span>
          )}
          {!running && !failed && step.event_type === "tool" && (
            <span className="od-think-chip">
              <Check className="h-2.5 w-2.5" />
              {latency(step.latency_ms) || "Xong"}
            </span>
          )}
        </div>
        {stepDetail(step) && <p className="od-think-detail">{stepDetail(step)}</p>}
        {running && step.phase === "drafting" && progress && (
          <span className="od-think-progress" aria-hidden>
            <span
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
            <button type="button" className="od-think-more" onClick={() => setOpen(!open)}>
              {open ? "Ẩn kết quả" : "Xem kết quả tool"}
            </button>
            {open && <pre className="od-think-output">{step.output}</pre>}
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
    <div className={cn("od-think", running && "od-think--running")}>
      <button
        type="button"
        className="od-think-header"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {running ? (
          <span className="od-running-orb" />
        ) : failed ? (
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
        ) : (
          <Brain className="h-3.5 w-3.5" />
        )}
        <span className="od-think-heading">
          {running
            ? current?.title
              ? stepTitle(current)
              : "Đang suy nghĩ"
            : failed
              ? "Dừng lại khi đang xử lý"
              : `Đã suy nghĩ${elapsed ? ` trong ${formatDuration(elapsed)}` : ""}`}
        </span>
        <span className="od-think-meta">
          {running && elapsed ? `${Math.floor(elapsed / 1000)}s · ` : ""}
          {visible.length} bước{toolCount ? ` · ${toolCount} công cụ` : ""}
        </span>
        <ChevronDown className={cn("od-think-chevron h-3.5 w-3.5", expanded && "rotate-180")} />
      </button>
      {expanded && (
        <ol className="od-think-list">
          {visible.length === 0 && (
            <li className="od-think-row od-think-row--last" data-status="running">
              <span className="od-think-node">
                <Loader2 className="h-3 w-3 animate-spin" />
              </span>
              <div className="od-think-body">
                <div className="od-think-title">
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
