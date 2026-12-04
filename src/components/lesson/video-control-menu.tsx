"use client";

/**
 * Menu chọn một mục trong thanh điều khiển video (phụ đề, tốc độ, chất lượng): DropdownMenu của shadcn với
 * danh sách radio. Không modal để không khoá cuộn/phím tắt của trang. Khi video vào toàn màn hình chỉ phần tử con
 * của khung video còn hiển thị, nên danh sách phải được portal vào chính khung đó (`container`) chứ không phải body.
 */

import type { ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface VideoControlMenuItem {
  value: string;
  label: string;
}

interface VideoControlMenuProps {
  /** Nút mở menu (đã có aria-label). */
  trigger: ReactNode;
  items: VideoControlMenuItem[];
  value: string;
  onValueChange: (value: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Khung video: nơi portal danh sách để còn hiện trong toàn màn hình. */
  container?: HTMLElement | null;
  minWidthClassName?: string;
}

export function VideoControlMenu({
  trigger,
  items,
  value,
  onValueChange,
  open,
  onOpenChange,
  container,
  minWidthClassName = "min-w-[120px]",
}: VideoControlMenuProps) {
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="end"
        sideOffset={8}
        container={container}
        className={cn("z-[60] rounded-lg border-0 bg-black/90 py-2 text-white", minWidthClassName)}
      >
        <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
          {items.map((item) => (
            <DropdownMenuRadioItem
              key={item.value}
              value={item.value}
              className="rounded-none py-1.5 pl-4 pr-4 text-sm focus:bg-white/10 focus:text-white data-[state=checked]:text-primary-400 [&>span:first-child]:hidden"
            >
              {item.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
