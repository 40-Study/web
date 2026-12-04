"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MessageSquare, Sparkles, SquarePen } from "lucide-react";
import { toast } from "sonner";
import { Button, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui";
import { normalizeRole } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import type { AiChatAttachment, AiChatPage } from "@/services/ai.service";
import { AiChatComposer } from "./ai-chat-composer";
import { AiChatMessage } from "./ai-chat-message";
import { AiStatusBanner } from "./ai-status-banner";
import { AiAttachPicker } from "./global/ai-attach-picker";
import { attachSourcesForRole } from "./global/ai-attach-sources";
import {
  ATTACHMENT_LIMIT_MESSAGE,
  addAttachment,
  isSameAttachment,
  removeAttachment,
  type AiAttachmentItem,
} from "./global/ai-attachments";
import { AiContextChips } from "./global/ai-context-chips";
import { pageContextTitle, pageHasChip } from "./global/ai-page-context";
import { replyAnnouncement } from "./reply-announcement";
import { MESSAGE_MAX_LENGTH, useAiChat } from "./use-ai-chat";

const STUDENT_SUGGESTIONS = [
  "Giải thích vòng lặp for trong Python bằng ví dụ ngắn",
  "Cách ôn tập hiệu quả trước kỳ kiểm tra?",
  "Đệ quy là gì và khi nào nên dùng?",
];

/** Câu gợi ý mở đầu theo vai trò; vai trò khác (quản trị, tổ chức) dùng bộ của học viên. */
const SUGGESTIONS_BY_ROLE: Record<string, string[]> = {
  PARENT: [
    "Lịch học tuần này của con thế nào?",
    "Gần đây con học những gì?",
    "Điểm số của con dạo này ra sao?",
    "Gợi ý khoá học phù hợp cho con",
  ],
  TEACHER: [
    "Lịch dạy tuần này của tôi",
    "Lớp nào đang cần chú ý?",
    "Giúp tôi soạn dàn ý cho bài học sắp tới",
  ],
};

export function starterSuggestions(role: string | null | undefined): string[] {
  return SUGGESTIONS_BY_ROLE[normalizeRole(role) ?? ""] ?? STUDENT_SUGGESTIONS;
}

interface AiChatPanelProps {
  /** "page": trang /ai-chat toàn màn hình. "drawer": nằm trong ngăn trợ lý mở từ mọi màn hình. */
  variant?: "page" | "drawer";
  /** Trang người dùng đang xem (suy từ route), gửi kèm câu hỏi trừ khi người dùng gỡ chip. */
  page?: AiChatPage;
  /** Tiêu đề thật của trang đang xem (document.title), dùng cho chip "Đang xem: …". */
  pageTitle?: string | null;
  /** Nút phụ ở thanh tiêu đề (nút đóng của ngăn trợ lý). */
  headerAction?: ReactNode;
}

/**
 * Màn hình chat với trợ lý AI theo phong cách sáng tối giản của AIZ:
 * nền sáng `bg-muted/50`, cột hội thoại căn giữa không khung nặng, khung nhập thẻ trắng nổi,
 * tiến trình suy nghĩ realtime thu gọn được phía trên mỗi câu trả lời.
 */
export function AiChatPanel({ variant = "page", page, pageTitle, headerAction }: AiChatPanelProps = {}) {
  const userId = useAuthStore((s) => s.user?.id ?? "");
  const role = useAuthStore((s) => s.activeRole);
  const { messages, isSending, send, retry, stop, reset, setActionStatus } = useAiChat(userId);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<AiAttachmentItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  /** Đường dẫn mà người dùng đã gỡ chip "Đang xem"; sang trang khác thì chip hiện lại. */
  const [dismissedPath, setDismissedPath] = useState<string | null>(null);
  const attachButtonRef = useRef<HTMLButtonElement>(null);
  const isDrawer = variant === "drawer";
  const attachSources = attachSourcesForRole(role);
  const pageDismissed = !!page && dismissedPath === page.path;
  const pageChipTitle = page && pageHasChip(page) && !pageDismissed ? pageContextTitle(page, pageTitle) : null;
  const endRef = useRef<HTMLDivElement>(null);
  const tooLong = draft.length > MESSAGE_MAX_LENGTH;
  const last = messages[messages.length - 1];
  const isEmpty = messages.length === 0;

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, last?.content, last?.thinkingSteps?.length]);

  // Đổi tài khoản hoặc đổi vai trò: mục đính kèm đang chọn (con, lớp...) thuộc ngữ cảnh cũ, không được đi theo.
  useEffect(() => {
    setAttachments([]);
    setPickerOpen(false);
    setDismissedPath(null);
  }, [userId, role]);

  const submit = (text = draft) => {
    const sent = send(text, { page: pageDismissed ? undefined : page, attachments });
    if (sent) {
      setDraft("");
      setPickerOpen(false);
    }
  };

  const toggleAttachment = (item: AiAttachmentItem) => {
    if (attachments.some((a) => isSameAttachment(a, item))) {
      setAttachments(removeAttachment(attachments, item));
      return;
    }
    const result = addAttachment(attachments, item);
    if (result.added) setAttachments(result.list);
    else if (result.reason === "limit") toast.info(ATTACHMENT_LIMIT_MESSAGE);
  };

  const closePicker = () => {
    setPickerOpen(false);
    attachButtonRef.current?.focus();
  };

  const startNewChat = () => {
    reset();
    setAttachments([]);
    setPickerOpen(false);
  };

  const composer = (
    <AiChatComposer
      draft={draft}
      setDraft={setDraft}
      tooLong={tooLong}
      isSending={isSending}
      onSubmit={submit}
      onStop={stop}
      compact={isDrawer}
      attach={
        attachSources.length > 0
          ? {
              open: pickerOpen,
              count: attachments.length,
              onToggle: () => setPickerOpen((open) => !open),
              buttonRef: attachButtonRef,
            }
          : undefined
      }
    >
      {pickerOpen && attachSources.length > 0 && (
        <AiAttachPicker
          userId={userId}
          role={role}
          sources={attachSources}
          selected={attachments}
          onToggle={toggleAttachment}
          onClose={closePicker}
        />
      )}
      {(pageChipTitle || attachments.length > 0) && (
        <div className="mb-2">
          <AiContextChips
            pageTitle={pageChipTitle}
            onRemovePage={() => setDismissedPath(page?.path ?? null)}
            attachments={attachments}
            onRemoveAttachment={(item: AiChatAttachment) => setAttachments(removeAttachment(attachments, item))}
          />
        </div>
      )}
    </AiChatComposer>
  );
  const Heading = isDrawer ? "h2" : "h1";

  return (
    <section
      aria-label="Trợ lý AI"
      className={cn(
        "flex min-h-0 flex-col bg-muted/50 text-foreground",
        isDrawer ? "h-full" : "h-[calc(100dvh-8.5rem)] lg:h-[calc(100dvh-4rem)]"
      )}
    >
      {/* Thanh tiêu đề tối giản kiểu ChatHeader của AIZ */}
      <header className="flex shrink-0 items-center justify-between border-b border-border bg-card/90 px-4 py-2.5 backdrop-blur-sm sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-blue-600 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <Heading className="shrink-0 whitespace-nowrap text-sm font-semibold text-foreground">Trợ lý AI</Heading>
          <AiStatusBanner />
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isDrawer ? (
            // Ngăn kéo hẹp (440px): chỉ biểu tượng để tiêu đề và huy hiệu trạng thái đủ chỗ; tên truy cập + tooltip giữ nguyên chữ.
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={startNewChat}
                    disabled={isEmpty}
                    aria-label="Cuộc trò chuyện mới"
                    className="h-8 w-8 shrink-0"
                  >
                    <SquarePen className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Cuộc trò chuyện mới</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={startNewChat}
              disabled={isEmpty}
              className="h-auto gap-1.5 px-2.5 py-1.5 text-xs"
            >
              <SquarePen className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              Cuộc trò chuyện mới
            </Button>
          )}
          {headerAction}
        </div>
      </header>

      {isEmpty ? (
        /* Trạng thái trống căn giữa giống EmptyChatState.vue của AIZ */
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8">
          <div className="flex w-full max-w-2xl flex-col items-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-blue-600 shadow-xs">
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-center text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Tôi có thể giúp gì cho bạn hôm nay?
            </h2>
            <p className="mt-1.5 mb-6 text-center text-sm text-muted-foreground">
              Hỏi về bài học, gỡ lỗi lập trình hoặc lập kế hoạch ôn tập hiệu quả.
            </p>

            {composer}

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {starterSuggestions(role).map((s) => (
                <Button
                  key={s}
                  type="button"
                  variant="outline"
                  onClick={() => submit(s)}
                  className="h-auto whitespace-normal rounded-full px-3.5 py-1.5 text-xs font-normal text-muted-foreground hover:text-foreground"
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-6 pb-8">
            <ol
              aria-label="Cuộc trò chuyện"
              aria-busy={isSending}
              className="mx-auto w-full max-w-2xl space-y-6 xl:max-w-3xl"
            >
              {messages.map((m) => (
                <AiChatMessage
                  key={m.id}
                  message={m}
                  canRetry={!isSending}
                  onRetry={retry}
                  onActionStatus={setActionStatus}
                />
              ))}
            </ol>
            <p role="status" className="sr-only">
              {replyAnnouncement(messages, isSending)}
            </p>
            <div ref={endRef} />
          </div>

          <div className="shrink-0 bg-background/95 px-4 pt-2 pb-4 backdrop-blur-sm">
            <div className="mx-auto w-full max-w-2xl xl:max-w-3xl">
              {composer}
              <p className="mt-2 text-center text-[11px] text-muted-foreground">
                AI có thể sai, hãy kiểm tra lại thông tin quan trọng.
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
