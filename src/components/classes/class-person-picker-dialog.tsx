"use client";

import type { ComponentProps } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PersonPicker } from "@/components/classes/person-picker";

/**
 * Hộp thoại chứa ô tìm người (ghi danh học viên / gán giảng viên). Ô tìm chỉ được dựng khi hộp thoại mở nên
 * không gọi API ứng viên khi giảng viên chưa bấm nút. Giữ hộp thoại mở sau mỗi lần thêm để thêm liên tiếp nhiều người.
 */
export function ClassPersonPickerDialog({
  open,
  onOpenChange,
  title,
  description,
  ...pickerProps
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
} & ComponentProps<typeof PersonPicker>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <PersonPicker {...pickerProps} />
      </DialogContent>
    </Dialog>
  );
}
