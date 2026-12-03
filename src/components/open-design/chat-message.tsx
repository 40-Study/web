"use client";
import { useState } from "react";
import {
  Check,
  Copy,
  FileText,
  ListChecks,
  Presentation,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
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
  return (
    <article className={`od-message od-message--${message.role}`}>
      <div className="od-message-label">
        {message.role === "assistant" ? (
          <>
            <span className="od-assistant-avatar">
              <Sparkles className="h-3 w-3" />
            </span>
            ForteX AI
          </>
        ) : (
          "Bạn"
        )}
      </div>
      {(message.files.length > 0 || message.skills.length > 0) && (
        <div className="od-message-attachments">
          {message.files.map((file) => (
            <span key={file}>
              <FileText className="h-3 w-3" />
              {file}
            </span>
          ))}
          {message.skills.map((skill) => (
            <span key={skill}>
              <Sparkles className="h-3 w-3" />
              {skill}
            </span>
          ))}
        </div>
      )}
      {message.role === "assistant" && message.steps && message.steps.length > 0 && (
        <ThinkingTimeline steps={message.steps} durationMs={message.durationMs} />
      )}
      {message.role === "assistant" ? (
        <AiMarkdown
          text={message.text}
          className="od-message-text od-message-markdown space-y-2.5 break-words text-[13.5px] leading-[1.65] text-foreground"
        />
      ) : (
        <p className="od-message-text">{message.text}</p>
      )}
      {message.role === "assistant" && artifact && (
        <button className="od-chat-artifact" onClick={onOpen}>
          <span className="od-chat-artifact-icon">
            <KindIcon kind={artifact.kind} className="h-5 w-5" />
          </span>
          <span>
            <strong>{artifact.title}</strong>
            <small>
              {artifact.kind === "slides"
                ? `${artifact.slides.length} slide · Bản trình bày`
                : artifact.kind === "quiz"
                  ? `${artifact.questions.length} câu hỏi · Có đáp án và chấm thử`
                  : `${KIND_META[artifact.kind].label} · ${artifactSummary(artifact)}`}
            </small>
          </span>
          <ArrowUpRight className="h-4 w-4" />
        </button>
      )}
      {message.role === "assistant" && artifact && save && (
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
      {message.role === "assistant" && (
        <div className="od-message-actions">
          <button
            aria-label="Sao chép câu trả lời"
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
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? "Đã sao chép" : "Sao chép"}
          </button>
          {copyError && (
            <span role="status">Chưa sao chép được. Bạn có thể chọn văn bản để sao chép.</span>
          )}
        </div>
      )}
    </article>
  );
}
