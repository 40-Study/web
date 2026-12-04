"use client";

import { useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { StartClassNowForm } from "@/components/teacher/start-class-now-form";

interface StartClassNowDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Đứng trong trang một lớp: bỏ bước chọn lớp. */
  fixedClassId?: string;
  fixedClassName?: string;
}

/** Hộp thoại "Dạy ngay"; không đóng được khi đang mở phòng. Nội dung (và dữ liệu lớp) chỉ tải khi hộp thoại mở. */
export function StartClassNowDialog({ open, onOpenChange, fixedClassId, fixedClassName }: StartClassNowDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent className="max-w-md">
        <StartClassNowForm
          fixedClassId={fixedClassId}
          fixedClassName={fixedClassName}
          onCancel={() => onOpenChange(false)}
          onBusyChange={setBusy}
        />
      </DialogContent>
    </Dialog>
  );
}
