"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import type { AiChatPage } from "@/services/ai.service";
import { AiChatPanel } from "../ai-chat-panel";

interface Props {
  open: boolean;
  onClose: () => void;
  page: AiChatPage;
  pageTitle: string | null;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Ngăn trợ lý AI mở từ mọi màn hình: cột bên phải trên máy tính, phủ toàn màn hình trên điện thoại. Là hộp thoại
 * chặn (giữ focus bên trong, Esc đóng, bấm nền mờ đóng). Khi đóng chỉ ẩn đi chứ không gỡ, để câu trả lời đang
 * stream không bị huỷ giữa chừng; nơi gọi trả focus về nút mở.
 */
export function AiAssistantDrawer({ open, onClose, page, pageTitle }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);

  // Đưa focus vào ô nhập khi mở; khoá cuộn trang nền (trả lại đúng giá trị cũ khi đóng).
  useEffect(() => {
    if (!open) return;
    const node = dialogRef.current;
    (node?.querySelector<HTMLElement>("textarea") ?? node)?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Phím gõ trong ngăn trợ lý không được lọt xuống trang nền (vd. trình phát video nghe J/K/Space ở document).
    e.nativeEvent.stopPropagation();
    // defaultPrevented: phần tử con đã tự xử lý Esc (bảng đính kèm đang mở chỉ đóng chính nó).
    if (e.key === "Escape" && !e.defaultPrevented) {
      onClose();
      return;
    }
    if (e.key !== "Tab") return;
    const node = e.currentTarget;
    const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === node)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div hidden={!open} className="fixed inset-0 z-50" data-testid="ai-assistant-drawer">
      <div className="absolute inset-0 bg-black/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Trợ lý AI"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="absolute inset-0 flex flex-col overflow-hidden bg-background shadow-overlay outline-none sm:left-auto sm:w-[440px] sm:border-l sm:border-border"
      >
        <AiChatPanel
          variant="drawer"
          page={page}
          pageTitle={pageTitle}
          headerAction={
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng trợ lý AI"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          }
        />
      </div>
    </div>
  );
}

export default AiAssistantDrawer;
