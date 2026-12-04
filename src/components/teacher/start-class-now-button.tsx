"use client";

import { useState } from "react";
import { Video } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { StartClassNowDialog } from "@/components/teacher/start-class-now-dialog";

interface StartClassNowButtonProps extends Pick<ButtonProps, "variant" | "size" | "className"> {
  /** Trang một lớp: bỏ bước chọn lớp. */
  classId?: string;
  classLabel?: string;
  /** Chỉ hiện biểu tượng ở màn hình hẹp (thanh trên cùng). */
  compact?: boolean;
}

/** Nút "Dạy ngay" kèm hộp thoại; dùng ở thanh trên cùng, trang lịch và trang lớp của giảng viên. */
export function StartClassNowButton({ classId, classLabel, compact, variant, size, className }: StartClassNowButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        aria-label="Dạy ngay"
        onClick={() => setOpen(true)}
      >
        <Video className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className={compact ? "hidden md:inline" : undefined}>Dạy ngay</span>
      </Button>
      <StartClassNowDialog open={open} onOpenChange={setOpen} fixedClassId={classId} fixedClassName={classLabel} />
    </>
  );
}
