"use client";

import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { AiChatPage } from "@/services/ai.service";
import { Button, Sheet, SheetContent, SheetTitle } from "@/components/ui";
import { AiChatPanel } from "../ai-chat-panel";

interface Props {
  open: boolean;
  onClose: () => void;
  page: AiChatPage;
  pageTitle: string | null;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Vùng thông báo (toast) vẫn phải bấm được khi ngăn mở: bấm vào đó không được tính là "bấm ra ngoài" để đóng ngăn. */
const TOAST_SELECTOR = "section[aria-label^='Notifications'], [data-sonner-toaster]";

/**
 * Ngăn trợ lý AI mở từ mọi màn hình: cột bên phải trên máy tính, phủ toàn màn hình trên điện thoại. Là Sheet (hộp
 * thoại chặn: giữ focus bên trong, Esc đóng, bấm nền mờ đóng, phần còn lại của trang bị ẩn khỏi trình đọc màn hình).
 *
 * Sheet gỡ nội dung khi đóng, nhưng câu trả lời đang stream không được bị huỷ giữa chừng. Vì vậy khung chat luôn
 * nằm trong cây React (qua portal vào một phần tử `host` giữ cố định), còn Sheet chỉ gắn `host` vào chỗ của nó mỗi
 * lần mở. Nơi gọi trả focus về nút mở.
 */
export function AiAssistantDrawer({ open, onClose, page, pageTitle }: Props) {
  const contentRef = useRef<HTMLDivElement>(null);
  // Chỉ chạy phía client (component được tải lười sau khi người dùng bấm), nhưng vẫn giữ an toàn cho SSR.
  const [host] = useState<HTMLDivElement | null>(() => {
    if (typeof document === "undefined") return null;
    const el = document.createElement("div");
    el.className = "h-full min-h-0";
    return el;
  });

  const attachHost = useCallback(
    (slot: HTMLDivElement | null) => {
      if (slot && host) slot.appendChild(host);
    },
    [host]
  );

  const isInsideAssistant = (target: EventTarget | null) =>
    target instanceof Node && (!!host?.contains(target) || !!(target instanceof Element && target.closest(TOAST_SELECTOR)));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Phím gõ trong ngăn trợ lý không được lọt xuống trang nền (vd. trình phát video nghe J/K/Space ở document).
    e.nativeEvent.stopPropagation();
    if (e.key !== "Tab") return;
    // Focus nằm trong khung chat (ngoài cây React của Sheet) nên tự giữ vòng Tab.
    const node = e.currentTarget;
    const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!host) return null;

  return (
    <>
      <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
        {/* ui-primitives-ignore: Radix DialogContent không phát aria-modal; giữ để trình đọc màn hình coi là hộp thoại modal */}
        <SheetContent
          ref={contentRef}
          side="right"
          data-testid="ai-assistant-drawer"
          aria-modal="true"
          aria-describedby={undefined}
          // z-index cao hơn mọi lớp nổi của phòng học trực tuyến (các bảng trong phòng dùng z-index tới 1000).
          // [&>button]:hidden ẩn nút X dựng sẵn của Sheet: khung chat đã có nút đóng riêng ở thanh tiêu đề.
          className="z-[1100] flex w-full max-w-none flex-col gap-0 overflow-hidden bg-background p-0 outline-none sm:w-[440px] sm:max-w-[440px] [&>button]:hidden"
          onOpenAutoFocus={(e) => {
            // Đưa focus vào ô nhập khi mở.
            e.preventDefault();
            (host.querySelector<HTMLElement>("textarea") ?? contentRef.current)?.focus();
          }}
          // Đang gõ tiếng Việt/CJK bằng bộ gõ: Esc là để huỷ cụm đang gõ, không phải đóng ngăn.
          // Bảng đính kèm đang mở tự xử lý Esc của nó (đóng riêng bảng đó), nên ngăn không đóng theo.
          onEscapeKeyDown={(e) => {
            const target = e.target instanceof Element ? e.target : null;
            if (e.isComposing || e.keyCode === 229 || target?.closest("[data-dismiss-scope]")) e.preventDefault();
          }}
          onPointerDownOutside={(e) => isInsideAssistant(e.target) && e.preventDefault()}
          onFocusOutside={(e) => isInsideAssistant(e.target) && e.preventDefault()}
        >
          <SheetTitle className="sr-only">Trợ lý AI</SheetTitle>
          <div ref={attachHost} className="h-full min-h-0" />
        </SheetContent>
      </Sheet>
      {createPortal(
        <div className="h-full min-h-0" onKeyDown={onKeyDown}>
          <AiChatPanel
            variant="drawer"
            page={page}
            pageTitle={pageTitle}
            headerAction={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label="Đóng trợ lý AI"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            }
          />
        </div>,
        host
      )}
    </>
  );
}

export default AiAssistantDrawer;
