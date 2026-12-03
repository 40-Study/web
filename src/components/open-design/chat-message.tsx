"use client";
import { useState } from "react";
import { ArrowUpRight, Check, Copy, FileText, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  KIND_META,
  artifactSummary,
  type DesignProject,
  type SaveTarget,
  type TeachingArtifact,
} from "@/lib/open-design/project";
import { KindIcon } from "./kind-icon";
import { AiMarkdown } from "@/components/ai/ai-markdown";
import { ThinkingTimeline } from "./thinking-timeline";
import { SaveToLessonCard } from "./lesson-picker";

const CHIP =
  "inline-flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-xs text-muted-foreground";

export function StudioChatMessage({
  message,
  artifact,
  onOpen,
  save,
}: {
  message: DesignProject["messages"][number];
  artifact?: TeachingArtifact | null;
  onOpen: () => void;
  /** Có khi tin nhắn mang bản nháp mới nhất: thẻ lưu vào bài giảng. */
  save?: {
    fallbackTarget?: SaveTarget;
    saving: boolean;
    disabled: boolean;
    onSave: (target: SaveTarget) => void;
    onChoose: () => void;
  };
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const isAssistant = message.role === "assistant";
  const chips = (message.files.length > 0 || message.skills.length > 0) && (
    <div className={cn("mb-2 flex flex-wrap gap-1.5", !isAssistant && "justify-end")}>
      {message.files.map((file) => (
        <span key={file} className={CHIP}>
          <FileText className="h-3 w-3 shrink-0" />
          <span className="max-w-40 truncate">{file}</span>
        </span>
      ))}
      {message.skills.map((skill) => (
        <span key={skill} className={CHIP}>
          <Sparkles className="h-3 w-3 shrink-0" />
          {skill}
        </span>
      ))}
    </div>
  );
  if (!isAssistant)
    return (
      <article className="flex justify-end">
        <div className="max-w-[88%]">
          <span className="sr-only">Bạn:</span>
          {chips}
          <p className="whitespace-pre-wrap break-words rounded-3xl bg-blue-50 px-4 py-2.5 text-sm leading-relaxed text-foreground dark:bg-primary/15">
            {message.text}
          </p>
        </div>
      </article>
    );
  return (
    <article className="flex gap-2.5">
      <span
        className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"
        aria-hidden
      >
        <Sparkles className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-xs font-semibold text-muted-foreground">ForteX AI</p>
        {chips}
        {message.steps && message.steps.length > 0 && (
          <ThinkingTimeline steps={message.steps} durationMs={message.durationMs} />
        )}
        <AiMarkdown
          text={message.text}
          className="space-y-2.5 break-words text-sm leading-relaxed text-foreground"
        />
        {artifact && (
          <button
            type="button"
            onClick={onOpen}
            className="mt-3 flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left shadow-xs transition-colors hover:border-input hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <KindIcon kind={artifact.kind} className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <strong className="block truncate text-sm font-semibold">{artifact.title}</strong>
              <small className="block truncate text-xs text-muted-foreground">
                {artifact.kind === "slides"
                  ? `${artifact.slides.length} slide · Bản trình bày`
                  : artifact.kind === "quiz"
                    ? `${artifact.questions.length} câu hỏi · Có đáp án và chấm thử`
                    : `${KIND_META[artifact.kind].label} · ${artifactSummary(artifact)}`}
              </small>
            </span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        )}
        {artifact && save && (
          <SaveToLessonCard
            kind={artifact.kind}
            target={message.saveTarget ?? save.fallbackTarget}
            saved={message.saved}
            saving={save.saving}
            disabled={save.disabled}
            onSave={save.onSave}
            onChoose={save.onChoose}
          />
        )}
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            aria-label="Sao chép câu trả lời"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(message.text);
                setCopied(true);
                setCopyError(false);
              } catch {
                setCopyError(true);
              }
            }}
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Đã sao chép" : "Sao chép"}
          </button>
          {copyError && (
            <span role="status" className="text-xs text-muted-foreground">
              Chưa sao chép được. Bạn có thể chọn văn bản để sao chép.
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
