"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Có DialogDescription trong cây hay không: chỉ khi có mới để Radix nối aria-describedby (tránh cảnh báo thiếu mô tả). */
const DescriptionRegistryContext = React.createContext<{
  hasDescription: boolean;
  setHasDescription: (value: boolean) => void;
}>({ hasDescription: false, setHasDescription: () => {} });

function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const [hasDescription, setHasDescription] = React.useState(false);
  return (
    <DescriptionRegistryContext.Provider value={{ hasDescription, setHasDescription }}>
      <DialogPrimitive.Root {...props} />
    </DescriptionRegistryContext.Provider>
  );
}

const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/**
 * Ghi phần tử đang focus NGAY TRONG render lúc hộp thoại vừa dựng. Phải ở render chứ không phải effect/onOpenAutoFocus:
 * autoFocus của ô nhập bên trong chạy lúc commit, trước effect của Radix, nên lúc đó đã chỉ còn thấy phần tử bên trong
 * hộp thoại (đóng hộp thoại thì nó bị gỡ và focus rơi về <body>). Lúc render DOM chưa đổi, activeElement vẫn là nút đã mở.
 */
function RecordOpener({ target }: { target: React.MutableRefObject<Element | null> }) {
  const recorded = React.useRef(false);
  if (!recorded.current) {
    recorded.current = true;
    target.current = typeof document === "undefined" ? null : document.activeElement;
  }
  return null;
}

interface DialogContentProps extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** Nút X góc phải. Tắt khi hộp thoại tự có nút đóng riêng. */
  showCloseButton?: boolean;
}

/**
 * Cấu trúc giữ như bản cũ để các chỗ gọi không phải đổi class: khung ngoài nhận className (kích thước, max-h,
 * overflow), khối trong `p-6` chứa nội dung, nút X là con trực tiếp của khung ngoài. Overlay là lớp cuộn,
 * nội dung `m-auto` nên hộp cao hơn màn hình vẫn cuộn được thay vì bị cắt.
 */
const DialogContent = React.forwardRef<React.ElementRef<typeof DialogPrimitive.Content>, DialogContentProps>(
  ({ className, children, showCloseButton = true, onCloseAutoFocus, ...props }, ref) => {
    const { hasDescription } = React.useContext(DescriptionRegistryContext);
    // Radix chỉ trả focus về DialogTrigger; Dialog điều khiển bằng `open` (không có Trigger) thì focus rơi về <body>.
    // Nút đã mở hộp thoại (xem RecordOpener) để trả focus lại khi đóng.
    const returnFocusRef = React.useRef<Element | null>(null);
    // Có flex trong className thì khối trong cũng là cột flex để vùng cuộn con co giãn đúng.
    const hasFlex = className?.includes("flex");
    return (
      <DialogPortal>
        <DialogOverlay className="flex overflow-y-auto p-4">
          <DialogPrimitive.Content
            ref={ref}
            // Radix cảnh báo khi không có mô tả: bỏ liên kết describedby cho tới khi có DialogDescription.
            {...(hasDescription ? {} : { "aria-describedby": undefined })}
            aria-modal="true"
            onCloseAutoFocus={(event) => {
              onCloseAutoFocus?.(event);
              if (event.defaultPrevented) return;
              const target = returnFocusRef.current;
              // Bỏ qua nếu nút mở đã rời DOM (vd. dòng vừa bị xoá): để Radix xử lý mặc định.
              if (target instanceof HTMLElement && target !== document.body && target.isConnected) {
                event.preventDefault();
                target.focus();
              }
            }}
            className={cn(
              "relative z-50 m-auto w-full max-w-lg rounded-3xl bg-card shadow-overlay duration-200 focus-visible:outline-none",
              "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-bottom-4",
              className
            )}
            {...props}
          >
            <RecordOpener target={returnFocusRef} />
            <div className={cn("p-6", hasFlex && "flex min-h-0 flex-1 flex-col")}>{children}</div>
            {showCloseButton && (
              <DialogPrimitive.Close
                data-dialog-close=""
                className="absolute right-4 top-4 z-10 rounded-full p-1 ring-offset-background transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                aria-label="Đóng hộp thoại"
              >
                <X className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </DialogPrimitive.Close>
            )}
          </DialogPrimitive.Content>
        </DialogOverlay>
      </DialogPortal>
    );
  }
);
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("break-words font-heading text-lg font-semibold text-foreground dark:text-white", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => {
  const { setHasDescription } = React.useContext(DescriptionRegistryContext);
  React.useEffect(() => {
    setHasDescription(true);
    return () => setHasDescription(false);
  }, [setHasDescription]);
  return (
    <DialogPrimitive.Description
      ref={ref}
      className={cn("mt-1 text-sm text-muted-foreground", className)}
      {...props}
    />
  );
});
DialogDescription.displayName = DialogPrimitive.Description.displayName;

function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mb-4", className)} {...props} />;
}

function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("mt-6 flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
