"use client";

import Link from "next/link";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { RoleSwitchList } from "@/components/layout/role-switch-list";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Một mục menu điều hướng (sidebar, bottom-nav, hộp "Khác"). */
export interface NavMenuItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Badge đặt góc trên phải icon (vd. số lời mời kết bạn). */
  badge?: ReactNode;
}

/**
 * Mục menu KHÔNG có tab riêng ở bottom-nav (Q3-11): lấy từ chính danh sách menu của sidebar nên thêm trang mới vào
 * sidebar là tự có mặt ở mobile, không phải sửa hai chỗ.
 */
export function getOverflowItems<T extends NavMenuItem>(menu: readonly T[], tabHrefs: readonly string[]): T[] {
  const shown = new Set(tabHrefs);
  return menu.filter((item) => !shown.has(item.href));
}

export interface MoreSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: NavMenuItem[];
  /** Tên vùng điều hướng trong hộp (trình đọc màn hình), vd. "Trang giảng viên khác". */
  navLabel: string;
}

/** Hộp "Khác" của bottom-nav: các trang còn lại của sidebar + chuyển vai trò (hamburger không có). */
export function MoreSheet({ open, onOpenChange, items, navLabel }: MoreSheetProps) {
  const close = () => onOpenChange(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mx-4 max-h-[80vh] max-w-sm overflow-y-auto">
        <DialogTitle className="mb-3">Khác</DialogTitle>
        <nav aria-label={navLabel} className="grid grid-cols-2 gap-2">
          {items.map((item) => (
            <Button
              key={item.href}
              asChild
              variant="outline"
              className="h-auto min-h-[44px] justify-start gap-2 whitespace-normal rounded-xl px-3 py-2 text-sm text-foreground"
            >
              <Link href={item.href} onClick={close}>
                <span className="relative shrink-0">
                  <item.icon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                  {item.badge}
                </span>
                <span className="min-w-0 break-words">{item.label}</span>
              </Link>
            </Button>
          ))}
        </nav>
        <RoleSwitchList onSwitch={close} className="mt-4 border-t border-border pt-3" />
      </DialogContent>
    </Dialog>
  );
}
