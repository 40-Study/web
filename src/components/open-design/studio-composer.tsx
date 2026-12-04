"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUp,
  ChevronDown,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { SourceDocument } from "@/lib/open-design/project";
import type { TeachingSkill } from "@/lib/open-design/skills";
import { aiNotConfiguredNotice } from "@/lib/open-design/ai-unavailable-copy";
const MENU_ITEM =
  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50";
const SEND =
  "grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

export function StudioComposer({
  prompt,
  onPrompt,
  documents,
  onRemove,
  onUpload,
  skill,
  onSkills,
  onRemoveSkill,
  count,
  onCount,
  busy,
  uploading,
  configured,
  onSend,
  onCancel,
  error,
  compact = false,
  isAdmin = false,
  contextSlot,
}: {
  prompt: string;
  onPrompt: (s: string) => void;
  documents: SourceDocument[];
  onRemove: (id: string) => void;
  onUpload: (files: File[]) => void;
  /** null = chưa gắn skill: hỏi đáp tự do, AI tự suy ra loại học liệu từ yêu cầu. */
  skill: TeachingSkill | null;
  onSkills: () => void;
  /** Gỡ skill để quay lại chế độ tự do; không truyền thì không hiện nút gỡ. */
  onRemoveSkill?: () => void;
  count: number;
  onCount: (n: number) => void;
  busy: boolean;
  uploading: boolean;
  configured: boolean;
  onSend: () => void;
  onCancel: () => void;
  error: string;
  compact?: boolean;
  /** Chỉ quản trị hệ thống thấy chỉ dẫn cấu hình; mặc định giảng viên (xem ai-unavailable-copy). */
  isAdmin?: boolean;
  /** Chip bối cảnh (bài giảng đang gắn) hiện trên đầu ô nhập. */
  contextSlot?: ReactNode;
}) {
  const file = useRef<HTMLInputElement>(null);
  // Gỡ skill làm nút X biến mất; đưa tiêu điểm sang nút "Gắn skill" để người dùng bàn phím không bị rơi ra ngoài.
  const attachButton = useRef<HTMLButtonElement>(null);
  const focusAttach = useRef(false);
  useEffect(() => {
    if (!skill && focusAttach.current) {
      focusAttach.current = false;
      attachButton.current?.focus();
    }
  }, [skill]);
  const [menu, setMenu] = useState(false);
  const locked = busy || uploading;
  // Ô số lượng chỉ áp dụng khi skill là slide hoặc trắc nghiệm.
  const counted = skill?.output === "slides" || skill?.output === "quiz";
  const toolbarButton =
    "inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50";
  const countLimit = skill?.output === "slides" ? 20 : 30;
  const countInvalid =
    counted && (!Number.isInteger(count) || count < 1 || count > countLimit);
  return (
    <form
      className={cn(
        "relative w-full rounded-2xl border bg-card p-3 shadow-sm transition-shadow",
        "focus-within:border-primary/50 focus-within:shadow-md focus-within:ring-2 focus-within:ring-primary/20",
        !compact && "sm:p-4"
      )}
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!locked) onUpload(Array.from(e.dataTransfer.files));
      }}
    >
      {contextSlot}
      {documents.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {documents.map((doc) => (
            <span
              key={doc.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-lg border bg-muted/50 py-1 pl-2 pr-1 text-sm"
            >
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <span className="max-w-40 truncate" title={doc.name}>
                {doc.name}
              </span>
              <button
                type="button"
                aria-label={`Gỡ ${doc.name}`}
                disabled={locked}
                className="grid h-6 w-6 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                onClick={() => onRemove(doc.id)}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <label className="sr-only" htmlFor={compact ? "studio-chat-prompt" : "studio-home-prompt"}>
        Nhắn cho AI
      </label>
      <textarea
        id={compact ? "studio-chat-prompt" : "studio-home-prompt"}
        rows={compact ? 3 : 4}
        className={cn(
          "block w-full resize-none border-0 bg-transparent px-1 py-0.5 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-60",
          "focus:outline-none focus-visible:outline-none",
          compact ? "max-h-40" : "max-h-64 sm:text-base"
        )}
        placeholder={
          compact
            ? "Bạn muốn chỉnh sửa gì tiếp?"
            : "Mô tả ý tưởng của bạn hoặc thả tài liệu vào đây…"
        }
        value={prompt}
        maxLength={6000}
        disabled={locked}
        onChange={(e) => onPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (!locked && configured && prompt.trim()) onSend();
          }
        }}
      />
      {uploading && (
        <p role="status" className="flex items-center gap-2 px-1 pb-1 text-sm text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Đang đọc tài liệu…
        </p>
      )}
      <div className="mt-2 flex items-center gap-1.5">
        <div className="relative">
          <button
            type="button"
            aria-label="Đính kèm và skills"
            aria-expanded={menu}
            className={cn(toolbarButton, "w-9 justify-center px-0")}
            disabled={locked}
            onClick={() => setMenu(!menu)}
          >
            <Plus className="h-5 w-5" />
          </button>
          {menu && (
            <>
              <button
                type="button"
                aria-label="Đóng menu đính kèm"
                className="fixed inset-0 z-20 cursor-default"
                onClick={() => setMenu(false)}
              />
              <div className="absolute bottom-full left-0 z-30 mb-2 w-56 rounded-xl border bg-popover p-1 text-popover-foreground shadow-raised">
                <button
                  type="button"
                  className={MENU_ITEM}
                  disabled={documents.length >= 3}
                  onClick={() => {
                    file.current?.click();
                    setMenu(false);
                  }}
                >
                  <Paperclip className="h-4 w-4" />
                  Đính kèm tài liệu
                </button>
                <button
                  type="button"
                  className={MENU_ITEM}
                  onClick={() => {
                    onSkills();
                    setMenu(false);
                  }}
                >
                  <Sparkles className="h-4 w-4" />
                  Gắn skill
                </button>
              </div>
            </>
          )}
        </div>
        <input
          ref={file}
          type="file"
          multiple
          accept=".pdf,.docx,.pptx,.txt,.md"
          aria-label="Đính kèm tài liệu"
          className="sr-only"
          disabled={locked || documents.length >= 3}
          onChange={(e) => {
            onUpload(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        {skill ? (
          <span className="inline-flex min-w-0 items-center rounded-lg border bg-muted/40">
            <button
              type="button"
              disabled={locked}
              className={cn(toolbarButton, "min-w-0 rounded-r-none")}
              onClick={onSkills}
            >
              <Sparkles className="h-4 w-4 shrink-0 text-primary" />
              <span className="max-w-32 truncate">{skill.name}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            </button>
            {onRemoveSkill && (
              <button
                type="button"
                aria-label={`Gỡ skill ${skill.name}`}
                disabled={locked}
                className="grid h-9 w-8 shrink-0 place-items-center rounded-r-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50"
                onClick={() => {
                  focusAttach.current = true;
                  onRemoveSkill();
                }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </span>
        ) : (
          <button
            ref={attachButton}
            type="button"
            disabled={locked}
            className={cn(toolbarButton, "min-w-0 border bg-muted/40")}
            onClick={onSkills}
          >
            <Sparkles className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>Gắn skill</span>
          </button>
        )}
        {skill && counted && (
          <label className="inline-flex h-9 items-center gap-1.5 rounded-lg px-1.5 text-sm text-muted-foreground">
            <span className="sr-only">{skill.output === "slides" ? "Số slide" : "Số câu hỏi"}</span>
            <input
              aria-label={skill.output === "slides" ? "Số slide" : "Số câu hỏi"}
              type="number"
              min={1}
              max={countLimit}
              value={count}
              disabled={locked}
              className="h-8 w-12 rounded-md border border-input bg-background text-center text-sm text-foreground [appearance:textfield] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-inner-spin-button]:appearance-none"
              onChange={(e) => onCount(Number(e.target.value))}
            />
            <span>{skill.output === "slides" ? "slide" : "câu"}</span>
          </label>
        )}
        <span
          className={cn(
            "ml-auto hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground",
            !compact && "sm:inline-flex"
          )}
        >
          <span
            className={cn("h-1.5 w-1.5 rounded-full", configured ? "bg-green-500" : "bg-amber-500")}
          />
          ForteX AI
        </span>
        {busy ? (
          <button
            className={cn(SEND, "bg-foreground text-background hover:bg-foreground/85", compact ? "ml-auto" : "ml-auto sm:ml-0")}
            type="button"
            aria-label="Dừng tạo"
            onClick={(event) => {
              if (event.detail <= 1) onCancel();
            }}
          >
            <Square className="h-4 w-4 fill-current" />
          </button>
        ) : (
          <button
            className={cn(
              SEND,
              compact ? "ml-auto" : "ml-auto sm:ml-0",
              "bg-primary text-primary-foreground shadow-xs hover:bg-primary-700 dark:hover:bg-primary-300",
              "disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
            )}
            type="submit"
            aria-label="Gửi tin nhắn"
            onClick={(event) => {
              // Stop can become Send before the second click of a double-click arrives.
              if (event.detail > 1) event.preventDefault();
            }}
            disabled={locked || !configured || !prompt.trim() || countInvalid}
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        )}
      </div>
      {!configured && (
        <p role="status" className="mt-3 border-t pt-2.5 text-sm text-muted-foreground">
          {aiNotConfiguredNotice(isAdmin)}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 border-t pt-2.5 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
