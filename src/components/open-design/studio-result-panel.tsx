"use client";
import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsDesktop } from "@/hooks/use-media-query";
import { PANEL_MAX, PANEL_MIN, clampPanelWidth, usePanelWidth } from "./studio-panel-width";

const KEY_STEP = 24;

/**
 * Panel kết quả của Studio. Máy tính: cột bên phải kéo đổi độ rộng được, nhớ theo người dùng. Màn hình hẹp: Sheet
 * toàn màn hình. Đóng thì không render gì và hội thoại chiếm toàn bộ bề rộng.
 */
export function StudioResultPanel({
  open,
  onClose,
  userID,
  children,
}: {
  open: boolean;
  onClose: () => void;
  userID?: string;
  children: ReactNode;
}) {
  const desktop = useIsDesktop();
  const { width, setWidth, commit } = usePanelWidth(userID);
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);
  const aside = useRef<HTMLElement>(null);

  if (!desktop) {
    return (
      <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
        {/* Sheet nằm trong portal, ngoài gốc `.teaching-tools` của workspace: tự mang lớp này để slide có biến màu chủ đề. */}
        <SheetContent side="right" className="teaching-tools w-full max-w-none gap-0 p-0 sm:max-w-none [&>button]:hidden">
          <SheetTitle className="sr-only">Kết quả của AI</SheetTitle>
          <SheetDescription className="sr-only">Xem trước, chỉnh sửa và lưu kết quả AI vừa tạo.</SheetDescription>
          {children}
        </SheetContent>
      </Sheet>
    );
  }
  if (!open) return null;

  const containerWidth = () => aside.current?.parentElement?.clientWidth;
  const resize = (next: number) => {
    const value = clampPanelWidth(next, containerWidth());
    setWidth(value);
    return value;
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { startX: event.clientX, startWidth: width };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    resize(drag.current.startWidth + (drag.current.startX - event.clientX));
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    commit(width);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta = event.key === "ArrowLeft" ? KEY_STEP : event.key === "ArrowRight" ? -KEY_STEP : 0;
    if (!delta) return;
    event.preventDefault();
    commit(resize(width + delta));
  };

  return (
    <aside
      ref={aside}
      aria-label="Kết quả của AI"
      style={{ width }}
      className="relative ml-3 flex min-h-0 shrink-0 flex-col overflow-hidden rounded-card border bg-card shadow-card"
    >
      {/* ui-primitives-ignore: tay nắm kéo đổi độ rộng (separator tương tác), chưa có primitive */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Kéo để đổi độ rộng kết quả"
        aria-valuenow={width}
        aria-valuemin={PANEL_MIN}
        aria-valuemax={PANEL_MAX}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onKeyDown={onKeyDown}
        className="absolute inset-y-0 left-0 z-20 w-1.5 cursor-col-resize touch-none bg-transparent transition-colors hover:bg-primary/30 focus-visible:bg-primary/40 focus-visible:outline-none"
      />
      {children}
    </aside>
  );
}
