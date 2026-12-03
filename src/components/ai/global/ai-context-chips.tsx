"use client";

import { Eye, Paperclip } from "lucide-react";
import type { AiChatAttachment } from "@/services/ai.service";
import { Badge, BadgeRemoveButton } from "@/components/ui";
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
  "max-w-full justify-start gap-1 border border-border bg-muted/60 py-0.5 pl-2 pr-1 text-[11px] text-foreground";

/** Hàng chip ngữ cảnh của một câu hỏi: "Đang xem: …" (suy từ route) và các mục người dùng đính kèm. */
export function AiContextChips({ pageTitle, onRemovePage, attachments, onRemoveAttachment }: Props) {
  if (!pageTitle && attachments.length === 0) return null;
  return (
    <ul aria-label="Ngữ cảnh gửi kèm câu hỏi" className="flex flex-wrap gap-1.5">
      {pageTitle && (
        <li>
          <Badge variant="outline" className={CHIP}>
            <Eye className="h-3 w-3 shrink-0 text-blue-600" aria-hidden="true" />
            <span className="truncate">Đang xem: {pageTitle}</span>
            {onRemovePage ? (
              <BadgeRemoveButton onClick={onRemovePage} aria-label="Không gửi trang đang xem" />
            ) : (
              <span className="w-1" />
            )}
          </Badge>
        </li>
      )}
      {attachments.map((item) => (
        <li key={`${item.kind}:${item.id}`}>
          <Badge variant="outline" className={CHIP}>
            <Paperclip className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">
              {ATTACHMENT_KIND_LABELS[item.kind]}: {item.title}
            </span>
            {onRemoveAttachment ? (
              <BadgeRemoveButton onClick={() => onRemoveAttachment(item)} aria-label={`Gỡ đính kèm ${item.title}`} />
            ) : (
              <span className="w-1" />
            )}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
