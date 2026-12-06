"use client";
import { useRef } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { StudioHistoryNav, type StudioHistoryNavProps } from "./studio-history-nav";

export const HISTORY_DRAWER_ID = "studio-history-drawer";

/** Ngăn lịch sử hội thoại trượt từ trái, phủ lên màn hình (mọi cỡ màn hình). */
export function StudioHistoryDrawer({ open, onClose, ...nav }: StudioHistoryNavProps & { open: boolean; onClose: () => void }) {
  const drawer = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        ref={drawer}
        side="left"
        id={HISTORY_DRAWER_ID}
        aria-label="Hội thoại AI"
        aria-describedby={undefined}
        className="flex w-72 max-w-[88%] flex-col gap-0 p-0 outline-none"
        onOpenAutoFocus={(event) => {
          // Mở ngăn: nhớ nút đã mở, chuyển tiêu điểm vào ngăn; đóng ngăn: trả tiêu điểm về nút đó (không có Trigger nên Radix không tự trả).
          event.preventDefault();
          opener.current = document.activeElement as HTMLElement | null;
          drawer.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus?.();
        }}
      >
        <div className="shrink-0 py-3 pl-5 pr-12">
          <SheetTitle className="text-base font-semibold">AI Studio</SheetTitle>
        </div>
        <StudioHistoryNav {...nav} />
      </SheetContent>
    </Sheet>
  );
}
