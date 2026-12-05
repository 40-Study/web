"use client";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  ArrowUp,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Sparkles,
  Square,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge, BadgeRemoveButton } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { SourceDocument } from "@/lib/open-design/project";
import type { TeachingSkill } from "@/lib/open-design/skills";
import { aiNotConfiguredNotice } from "@/lib/open-design/ai-unavailable-copy";
import { Label } from "@/components/ui/label";
const MENU_ITEM = "gap-2.5 rounded-lg px-3 py-2 text-sm";
const SEND = "h-8 w-8 shrink-0 rounded-full p-0";
/** Ô nhập một dòng, tự cao lên theo nội dung tới mức này (px) rồi cuộn. */
const MAX_INPUT_HEIGHT = 160;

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
  contextAction,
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
  /** Nút bối cảnh nhỏ (chọn bài giảng) trong hàng nút dưới ô nhập. */
  contextAction?: ReactNode;
}) {
  const file = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  // Một dòng mặc định; cao dần theo nội dung tới MAX_INPUT_HEIGHT (jsdom không đo được nên bỏ qua khi scrollHeight = 0).
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.scrollHeight > 0) el.style.height = `${Math.min(el.scrollHeight, MAX_INPUT_HEIGHT)}px`;
  }, [prompt]);
  // Gỡ skill làm nút X biến mất; đưa tiêu điểm sang nút "Gắn skill" để người dùng bàn phím không bị rơi ra ngoài.
  const attachButton = useRef<HTMLButtonElement>(null);
  const focusAttach = useRef(false);
  useEffect(() => {
    if (!skill && focusAttach.current) {
      focusAttach.current = false;
      attachButton.current?.focus();
    }
  }, [skill]);
  const locked = busy || uploading;
  // Ô số lượng chỉ áp dụng khi skill là slide hoặc trắc nghiệm.
  const counted = skill?.output === "slides" || skill?.output === "quiz";
  const toolbarButton = "h-8 gap-1.5 px-2 text-sm font-normal text-muted-foreground hover:text-foreground";
  const countLimit = skill?.output === "slides" ? 20 : 30;
  const countInvalid =
    counted && (!Number.isInteger(count) || count < 1 || count > countLimit);
  return (
    <TooltipProvider delayDuration={200}>
    <form
      className={cn(
        "relative w-full rounded-xl border bg-card px-2.5 py-2 shadow-sm transition-shadow",
        // Một chỉ báo duy nhất: vòng focus chung chỉ hiện quanh khung khi ô nhập đang focus; nút bên trong tự có vòng của nó.
        "[&:has(textarea:focus)]:border-ring [&:has(textarea:focus)]:shadow-md [&:has(textarea:focus)]:ring-[3px] [&:has(textarea:focus)]:ring-ring/75"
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
      {(skill || documents.length > 0) && (
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          {skill && (
            <Badge
              variant="outline"
              className="max-w-full justify-start gap-1.5 rounded-lg bg-muted/50 py-1 pl-2 pr-1 text-sm font-normal"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-primary" />
              <Button
                type="button"
                variant="ghost"
                disabled={locked}
                title="Đổi skill"
                className="h-auto min-w-0 p-0 text-sm font-normal text-foreground hover:bg-transparent"
                onClick={onSkills}
              >
                <span className="max-w-40 truncate">{skill.name}</span>
              </Button>
              {onRemoveSkill && (
                <BadgeRemoveButton
                  aria-label={`Gỡ skill ${skill.name}`}
                  disabled={locked}
                  className="m-0 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    focusAttach.current = true;
                    onRemoveSkill();
                  }}
                />
              )}
            </Badge>
          )}
          {documents.map((doc) => (
            <Badge
              key={doc.id}
              variant="outline"
              className="max-w-full justify-start gap-1.5 rounded-lg bg-muted/50 py-1 pl-2 pr-1 text-sm font-normal"
            >
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <span className="max-w-40 truncate" title={doc.name}>
                {doc.name}
              </span>
              <BadgeRemoveButton
                aria-label={`Gỡ ${doc.name}`}
                disabled={locked}
                className="m-0 text-muted-foreground hover:text-foreground"
                onClick={() => onRemove(doc.id)}
              />
            </Badge>
          ))}
        </div>
      )}
      <Label className="sr-only" htmlFor={compact ? "studio-chat-prompt" : "studio-home-prompt"}>
        Nhắn cho AI
      </Label>
      <Textarea
        ref={input}
        id={compact ? "studio-chat-prompt" : "studio-home-prompt"}
        rows={1}
        className="block min-h-0 resize-none border-0 bg-transparent px-1 py-1 text-sm leading-relaxed text-foreground shadow-none outline-none hover:border-0 focus-visible:border-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus:outline-none focus-visible:outline-none disabled:opacity-60 sm:text-[15px]"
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
      <div className="mt-1 flex items-center gap-0.5">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Đính kèm và skills"
              className={cn(toolbarButton, "w-8 justify-center px-0")}
              disabled={locked}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56 rounded-xl p-1 shadow-raised">
            <DropdownMenuItem
              className={MENU_ITEM}
              disabled={documents.length >= 3}
              onSelect={() => file.current?.click()}
            >
              <Paperclip className="h-4 w-4" />
              Đính kèm tài liệu
            </DropdownMenuItem>
            <DropdownMenuItem className={MENU_ITEM} onSelect={onSkills}>
              <Sparkles className="h-4 w-4" />
              Gắn skill
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {/* eslint-disable-next-line react/forbid-elements -- input file ẩn, được kích hoạt bằng mục menu */}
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
        {!skill && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                ref={attachButton}
                type="button"
                variant="ghost"
                disabled={locked}
                aria-label="Gắn skill"
                className={cn(toolbarButton, "w-8 justify-center px-0")}
                onClick={onSkills}
              >
                <Sparkles className="h-4 w-4 shrink-0" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">Gắn skill</TooltipContent>
          </Tooltip>
        )}
        {contextAction}
        {skill && counted && (
          <Label className="inline-flex h-8 items-center gap-1.5 rounded-lg px-1.5 text-sm text-muted-foreground">
            <span className="sr-only">{skill.output === "slides" ? "Số slide" : "Số câu hỏi"}</span>
            <div className="w-12">
              <Input
                aria-label={skill.output === "slides" ? "Số slide" : "Số câu hỏi"}
                type="number"
                min={1}
                max={countLimit}
                value={count}
                disabled={locked}
                className="h-7 rounded-md bg-background px-0 text-center text-sm text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                onChange={(e) => onCount(Number(e.target.value))}
              />
            </div>
            <span>{skill.output === "slides" ? "slide" : "câu"}</span>
          </Label>
        )}
        <span
          role="img"
          aria-label={configured ? "ForteX AI sẵn sàng" : "ForteX AI chưa cấu hình"}
          title={configured ? "ForteX AI" : "Chưa cấu hình AI"}
          className={cn("ml-auto mr-1.5 h-1.5 w-1.5 shrink-0 rounded-full", configured ? "bg-green-500" : "bg-amber-500")}
        />
        {busy ? (
          <Button
            className={cn(SEND, "bg-foreground text-background hover:bg-foreground/85 dark:hover:bg-foreground/85")}
            type="button"
            size="icon"
            aria-label="Dừng tạo"
            onClick={(event) => {
              if (event.detail <= 1) onCancel();
            }}
          >
            <Square className="h-4 w-4 fill-current" />
          </Button>
        ) : (
          <Button
            className={cn(
              SEND,
              "disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none"
            )}
            type="submit"
            size="icon"
            aria-label="Gửi tin nhắn"
            onClick={(event) => {
              // Stop can become Send before the second click of a double-click arrives.
              if (event.detail > 1) event.preventDefault();
            }}
            disabled={locked || !configured || !prompt.trim() || countInvalid}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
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
    </TooltipProvider>
  );
}
