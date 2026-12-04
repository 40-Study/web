"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Hai bổ sung duy nhất so với shadcn gốc, cả hai vì Radix không tự lo:
 * - Radix chỉ trả focus về `DialogTrigger`; hầu hết hộp thoại của app điều khiển bằng `open` (không có Trigger) nên
 *   Dialog nhớ phần tử đang focus trước khi mở (lắng nghe focusin khi đang đóng) và DialogContent trả focus lại đó.
 * - Radix cảnh báo khi thiếu DialogDescription: chỉ nối aria-describedby khi có DialogDescription trong cây.
 */
const DialogContext = React.createContext<{
  openerRef: React.MutableRefObject<Element | null>;
  hasDescription: boolean;
  setHasDescription: (value: boolean) => void;
}>({ openerRef: { current: null }, hasDescription: false, setHasDescription: () => {} });

function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const openerRef = React.useRef<Element | null>(null);
  const [hasDescription, setHasDescription] = React.useState(false);
  const isOpen = props.open;

  React.useEffect(() => {
    if (isOpen) return;
    // Không ghi đè activeElement lúc đóng lại: lúc đó focus đã ở trong hộp thoại vừa gỡ, còn opener giữ giá trị focusin cuối.
    openerRef.current ??= document.activeElement;
    const onFocusIn = (event: FocusEvent) => {
      openerRef.current = event.target as Element | null;
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [isOpen]);

  return (
    <DialogContext.Provider value={{ openerRef, hasDescription, setHasDescription }}>
      <DialogPrimitive.Root {...props} />
    </DialogContext.Provider>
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
      "fixed inset-0 z-[1100] bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

interface DialogContentProps extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** Phần tử chứa hộp thoại (mặc định document.body); đặt khi hộp thoại phải nằm trong phần tử fullscreen. */
  container?: HTMLElement | null;
  /** Class cho lớp nền mờ (vd. đổi z-index cùng với `className`). */
  overlayClassName?: string;
  /** Nút X góc phải. Tắt khi hộp thoại tự có nút đóng riêng. */
  showCloseButton?: boolean;
}

const DialogContent = React.forwardRef<React.ElementRef<typeof DialogPrimitive.Content>, DialogContentProps>(
  ({ className, children, showCloseButton = true, onCloseAutoFocus, container, overlayClassName, ...props }, ref) => {
    const { openerRef, hasDescription } = React.useContext(DialogContext);
    return (
      <DialogPortal container={container}>
        <DialogOverlay className={overlayClassName} />
        <DialogPrimitive.Content
          ref={ref}
          {...(hasDescription ? {} : { "aria-describedby": undefined })}
          aria-modal="true"
          onCloseAutoFocus={(event) => {
            onCloseAutoFocus?.(event);
            if (event.defaultPrevented) return;
            const target = openerRef.current;
            // Nút mở đã rời DOM (vd. dòng vừa bị xoá) thì để Radix xử lý mặc định.
            if (target instanceof HTMLElement && target !== document.body && target.isConnected) {
              event.preventDefault();
              target.focus();
            }
          }}
          className={cn(
            "fixed left-[50%] top-[50%] z-[1100] grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto rounded-3xl bg-card p-6 shadow-overlay duration-200 focus-visible:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%]",
            className
          )}
          {...props}
        >
          {children}
          {showCloseButton && (
            <DialogPrimitive.Close className="absolute right-4 top-4 rounded-full p-1 opacity-70 ring-offset-background transition-opacity hover:bg-muted hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
              <X className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Đóng hộp thoại</span>
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </DialogPortal>
    );
  }
);
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)} {...props} />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("break-words font-heading text-lg font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => {
  const { setHasDescription } = React.useContext(DialogContext);
  React.useEffect(() => {
    setHasDescription(true);
    return () => setHasDescription(false);
  }, [setHasDescription]);
  return <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />;
});
DialogDescription.displayName = DialogPrimitive.Description.displayName;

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
