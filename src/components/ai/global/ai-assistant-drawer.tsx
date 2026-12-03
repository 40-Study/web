"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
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

/** Phần tử con của <body> không bị khoá khi ngăn mở: vùng thông báo (toast) vẫn phải bấm được. */
const isToastRegion = (el: Element) =>
  el.matches("section[aria-label^='Notifications']") || !!el.querySelector(":scope > [data-sonner-toaster]");

/**
 * Ngăn trợ lý AI mở từ mọi màn hình: cột bên phải trên máy tính, phủ toàn màn hình trên điện thoại. Là hộp thoại
 * chặn (giữ focus bên trong, Esc đóng, bấm nền mờ đóng, phần còn lại của trang bị `inert`). Khi đóng chỉ ẩn đi chứ
 * không gỡ, để câu trả lời đang stream không bị huỷ giữa chừng; nơi gọi trả focus về nút mở.
 *
 * Dựng qua portal thẳng vào <body> với z-index cao hơn mọi lớp nổi của phòng học trực tuyến (các bảng trong phòng
 * dùng z-index tới 1000), nên không bị ngữ cảnh xếp chồng của trang nào che mất.
 */
export function AiAssistantDrawer({ open, onClose, page, pageTitle }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Portal chỉ dựng được sau khi có document (component này chỉ chạy phía client, nhưng vẫn giữ an toàn cho SSR).
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  // Khoá phần còn lại của trang: không Tab, không bấm, trình đọc màn hình không đọc nội dung phía sau.
  useEffect(() => {
    if (!open || !ready) return;
    const locked: HTMLElement[] = [];
    for (const el of Array.from(document.body.children)) {
      if (!(el instanceof HTMLElement) || el === rootRef.current || el.inert || isToastRegion(el)) continue;
      el.inert = true;
      locked.push(el);
    }
    return () => locked.forEach((el) => (el.inert = false));
  }, [open, ready]);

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
  }, [open, ready]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Phím gõ trong ngăn trợ lý không được lọt xuống trang nền (vd. trình phát video nghe J/K/Space ở document).
    e.nativeEvent.stopPropagation();
    // Đang gõ tiếng Việt/CJK bằng bộ gõ: Esc là để huỷ cụm đang gõ, không phải đóng ngăn.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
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

  if (!ready) return null;

  return createPortal(
    <div ref={rootRef} hidden={!open} className="fixed inset-0 z-[1100]" data-testid="ai-assistant-drawer">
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
    </div>,
    document.body
  );
}

export default AiAssistantDrawer;
