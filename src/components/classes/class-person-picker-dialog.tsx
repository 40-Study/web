"use client";

import type { ComponentProps, ReactNode } from "react";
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
  header,
  ...pickerProps
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** Phần đặt giữa mô tả và ô tìm (vd. ô chọn vai của giảng viên được gán). */
  header?: ReactNode;
} & ComponentProps<typeof PersonPicker>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {header}
        <PersonPicker {...pickerProps} />
      </DialogContent>
    </Dialog>
  );
}
