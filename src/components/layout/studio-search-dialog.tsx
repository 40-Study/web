"use client";

import { useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CategoryMenu } from "@/components/layout/category-menu";
import { GlobalSearch } from "@/components/layout/global-search";

/**
 * Tìm khoá học trong hộp thoại, dùng ở AI Studio (không có Header chung chứa ô tìm). Phím Ctrl/Cmd + K mở hộp thoại ở
 * mọi nơi trên trang; bên trong là chính GlobalSearch của Header, mở sẵn và đóng hộp thoại khi đóng/chọn kết quả.
 */
export function StudioSearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[18%] max-w-xl translate-y-0 gap-0 p-4" aria-describedby={undefined} showCloseButton={false}>
        <DialogTitle className="sr-only">Tìm khoá học</DialogTitle>
        <GlobalSearch className="block w-full" leadingSlot={<CategoryMenu />} defaultOpen onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
