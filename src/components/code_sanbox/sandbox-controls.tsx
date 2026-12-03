"use client";
import { forwardRef, type CSSProperties } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Theme } from "./types";

/**
 * Nút biểu tượng nhỏ của IDE sandbox: Button shadcn (ghost, icon) thu gọn cho giao diện dày kiểu VS Code.
 * Màu chữ/nền do nơi gọi truyền qua `style` theo bảng màu `Theme` của sandbox; `ibtn` giữ hiệu ứng hover
 * theo theme tối/sáng riêng của sandbox (xem GLOBAL_CSS ở CodeEditor và .cs-editor trong globals.css).
 */
export const SandboxIconButton = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, ...props }, ref) => (
    <Button
      ref={ref}
      type="button"
      variant="ghost"
      size="icon"
      className={cn("ibtn h-auto w-auto rounded-[5px] p-1 text-[13px] font-normal", className)}
      {...props}
    />
  )
);
SandboxIconButton.displayName = "SandboxIconButton";

/** Kiểu cho popup (Select/DropdownMenu) vẽ theo theme của sandbox thay vì theme của trang. */
export function sandboxPopupStyle(T: Theme): CSSProperties {
  return { background: T.sidebar, color: T.text, borderColor: T.border };
}
