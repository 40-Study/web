"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth.store";
import { ReportContentDialog } from "./report-content-dialog";
import type { ReportedType } from "@/services/report.service";

interface ReportContentButtonProps {
  targetType: Extract<ReportedType, "course" | "review" | "discussion" | "user">;
  targetId: string;
  targetLabel?: string;
  /** Người sở hữu nội dung (giảng viên của khoá): không tự báo cáo nội dung của mình. */
  ownerId?: string;
  className?: string;
}

/**
 * Nút "Báo cáo" cho người dùng đã đăng nhập. Khách không thấy nút (báo cáo cần tài khoản để chống lạm dụng),
 * chủ nội dung cũng không. Hộp thoại chỉ được dựng khi mở nên nút an toàn để đặt ở mọi header.
 */
export function ReportContentButton({ targetType, targetId, targetLabel, ownerId, className }: ReportContentButtonProps) {
  const [open, setOpen] = useState(false);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userId = useAuthStore((s) => s.user?.id);

  if (!isAuthenticated || !userId || !targetId) return null;
  if (ownerId && ownerId === userId) return null;

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={className}
        onClick={() => setOpen(true)}
        aria-label="Báo cáo nội dung"
      >
        <Flag className="h-4 w-4" aria-hidden="true" />
        <span className="ml-1.5">Báo cáo</span>
      </Button>
      {open && (
        <ReportContentDialog
          open
          onOpenChange={setOpen}
          targetType={targetType}
          targetId={targetId}
          targetLabel={targetLabel}
        />
      )}
    </>
  );
}
