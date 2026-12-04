"use client";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsDesktop } from "@/hooks/use-media-query";
import { PANEL_MAX, PANEL_MIN, autoPanelWidth, clampPanelWidth, usePanelWidth } from "./studio-panel-width";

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
  const { width: savedWidth, setWidth, commit, hasStored } = usePanelWidth(userID);
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);
  const aside = useRef<HTMLElement>(null);
  const shown = desktop && open;
  // Bề rộng vùng làm việc, đo lại khi mở và khi đổi cỡ cửa sổ: độ rộng đã lưu (từ màn hình rộng hơn) luôn bị kẹp lại để
  // cột hội thoại không tụt dưới mức tối thiểu. Chỉ kẹp khi hiển thị, không ghi đè giá trị đã lưu.
  const [containerW, setContainerW] = useState<number | undefined>();
  useLayoutEffect(() => {
    if (!shown) return;
    const measure = () => setContainerW(aside.current?.parentElement?.clientWidth || undefined);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [shown]);
  const width = clampPanelWidth(savedWidth, containerW);
  // Chưa có độ rộng người dùng đã kéo: chọn theo chiều cao khung để slide 16:9 lớn dần trên màn hình cao.
  useLayoutEffect(() => {
    const el = aside.current;
    if (!shown || !el?.parentElement || hasStored()) return;
    setWidth(autoPanelWidth(el.parentElement.clientWidth, el.clientHeight));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tính khi panel mở ra; hasStored/setWidth ổn định theo userID
  }, [shown, userID]);

  if (!desktop) {
    return (
      <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
        {/* Sheet nằm trong portal, ngoài gốc `.teaching-tools` của workspace: tự mang lớp này để slide có biến màu chủ đề. */}
        <SheetContent
          side="right"
          // Workspace tự trả tiêu điểm về nút/thẻ đã mở panel; không để Radix đặt lại về chỗ khác.
          onCloseAutoFocus={(event) => event.preventDefault()}
          className="teaching-tools w-full max-w-none gap-0 p-0 sm:max-w-none [&>button]:hidden"
        >
          <SheetTitle className="sr-only">Kết quả của AI</SheetTitle>
          <SheetDescription className="sr-only">Xem trước, chỉnh sửa và lưu kết quả AI vừa tạo.</SheetDescription>
          {children}
        </SheetContent>
      </Sheet>
    );
  }
  if (!open) return null;

  const resize = (next: number) => {
    const value = clampPanelWidth(next, aside.current?.parentElement?.clientWidth);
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
  // Kết thúc kéo dù là thả chuột, hệ điều hành huỷ con trỏ (pointercancel) hay mất quyền bắt con trỏ: không để kẹt.
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    commit(width);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      commit(resize(event.key === "Home" ? PANEL_MIN : PANEL_MAX));
      return;
    }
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
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onKeyDown={onKeyDown}
        className="absolute inset-y-0 left-0 z-20 w-1.5 cursor-col-resize touch-none bg-transparent transition-colors hover:bg-primary/30 focus-visible:bg-primary/40 focus-visible:outline-none"
      />
      {children}
    </aside>
  );
}
