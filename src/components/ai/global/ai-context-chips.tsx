"use client";

import { Eye, Paperclip, X } from "lucide-react";
import type { AiChatAttachment } from "@/services/ai.service";
import { ATTACHMENT_KIND_LABELS, type AiAttachmentItem } from "./ai-attachments";

interface Props {
  /** Tên trang đang xem; null khi không có trang đáng nói hoặc người dùng đã gỡ chip. */
  pageTitle: string | null;
  onRemovePage?: () => void;
  attachments: AiAttachmentItem[];
  /** Không truyền = chip chỉ để xem (tin đã gửi). */
  onRemoveAttachment?: (item: AiChatAttachment) => void;
}

const CHIP =
  "inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted/60 py-0.5 pl-2 pr-1 text-[11px] text-foreground";
const REMOVE =
  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

/** Hàng chip ngữ cảnh của một câu hỏi: "Đang xem: …" (suy từ route) và các mục người dùng đính kèm. */
export function AiContextChips({ pageTitle, onRemovePage, attachments, onRemoveAttachment }: Props) {
  if (!pageTitle && attachments.length === 0) return null;
  return (
    <ul aria-label="Ngữ cảnh gửi kèm câu hỏi" className="flex flex-wrap gap-1.5">
      {pageTitle && (
        <li className={CHIP}>
          <Eye className="h-3 w-3 shrink-0 text-blue-600" aria-hidden="true" />
          <span className="truncate">Đang xem: {pageTitle}</span>
          {onRemovePage ? (
            <button type="button" onClick={onRemovePage} aria-label="Không gửi trang đang xem" className={REMOVE}>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : (
            <span className="w-1" />
          )}
        </li>
      )}
      {attachments.map((item) => (
        <li key={`${item.kind}:${item.id}`} className={CHIP}>
          <Paperclip className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">
            {ATTACHMENT_KIND_LABELS[item.kind]}: {item.title}
          </span>
          {onRemoveAttachment ? (
            <button
              type="button"
              onClick={() => onRemoveAttachment(item)}
              aria-label={`Gỡ đính kèm ${item.title}`}
              className={REMOVE}
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : (
            <span className="w-1" />
          )}
        </li>
      ))}
    </ul>
  );
}
