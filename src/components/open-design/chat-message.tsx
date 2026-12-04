"use client";
import { ArrowUpRight, FileText, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  KIND_META,
  artifactSummary,
  type DesignProject,
  type SaveTarget,
  type TeachingArtifact,
} from "@/lib/open-design/project";
import { KindIcon } from "./kind-icon";
import { AiAssistantHeader } from "@/components/ai/ai-assistant-header";
import { AiMarkdown } from "@/components/ai/ai-markdown";
import { AiMessageActions } from "@/components/ai/ai-message-actions";
import { ThinkingTimeline } from "./thinking-timeline";
import { SaveToLessonCard } from "./lesson-picker";

const CHIP =
  "inline-flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-xs text-muted-foreground";

export function StudioChatMessage({
  message,
  artifact,
  onOpen,
  panelOpen = false,
  save,
}: {
  message: DesignProject["messages"][number];
  artifact?: TeachingArtifact | null;
  onOpen: () => void;
  /** Panel kết quả đang mở: thẻ hiện trạng thái thay vì mũi tên. */
  panelOpen?: boolean;
  /** Có khi tin nhắn mang bản nháp mới nhất: thẻ lưu vào bài giảng. */
  save?: {
    fallbackTarget?: SaveTarget;
    saving: boolean;
    disabled: boolean;
    onSave: (target: SaveTarget) => void;
    onChoose: () => void;
  };
}) {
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
          <p className="whitespace-pre-wrap break-words rounded-2xl bg-muted px-3.5 py-2 text-sm leading-relaxed text-foreground">
            {message.text}
          </p>
        </div>
      </article>
    );
  return (
    <article className="min-w-0">
      <AiAssistantHeader name="ForteX AI" />
      <div className="min-w-0">
        {chips}
        {message.steps && message.steps.length > 0 && (
          <ThinkingTimeline steps={message.steps} durationMs={message.durationMs} />
        )}
        <AiMarkdown
          text={message.text}
          className="space-y-2.5 break-words text-sm leading-relaxed text-foreground"
        />
        {artifact && (
          <Button
            type="button"
            variant="ghost"
            onClick={onOpen}
            aria-expanded={panelOpen}
            className="mt-3 h-auto w-full justify-start gap-3 whitespace-normal rounded-xl border bg-card p-3 text-left text-base font-normal shadow-xs hover:border-input hover:bg-muted/50 focus-visible:ring-primary"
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
            {panelOpen ? (
              <span className="shrink-0 text-xs font-medium text-primary">Đang mở</span>
            ) : (
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
          </Button>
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
        <AiMessageActions content={message.text} copyLabel="Sao chép câu trả lời" />
      </div>
    </article>
  );
}
