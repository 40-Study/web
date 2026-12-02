"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClassInfoEditDialog } from "@/components/classes/class-info-edit-dialog";
import type { Class } from "@/services/class.service";
import { cn } from "@/lib/utils";

/** Nút "Sửa thông tin lớp" kèm hộp sửa, dùng ở thẻ lớp của danh sách. Nơi gọi tự quyết ai được thấy nút. */
export function ClassInfoEditButton({ cls, className }: { cls: Class; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" className={cn("gap-1", className)} onClick={() => setOpen(true)}>
        <Pencil className="h-4 w-4" aria-hidden="true" />
        Sửa thông tin lớp
      </Button>
      <ClassInfoEditDialog cls={cls} open={open} onOpenChange={setOpen} />
    </>
  );
}
