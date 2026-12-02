import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

interface TeacherPageHeaderProps {
  /** Tiêu đề trang (h1). Nhận ReactNode để trang chi tiết gắn kèm huy hiệu trạng thái. */
  title: ReactNode;
  /** Một dòng mô tả ngắn, chữ mờ. */
  description?: ReactNode;
  /** Nút của trang: nút chính đặt CUỐI (ngoài cùng bên phải); thao tác hiếm để trong menu "⋯". */
  actions?: ReactNode;
  /** Có thì hiện link quay lại phía trên tiêu đề. */
  backHref?: string;
  backLabel?: string;
  /** Cấp thẻ tiêu đề; trang nằm trong khung đã có h1 (vd. khu tổ chức) truyền "h2" để trang chỉ có một h1. */
  headingLevel?: "h1" | "h2";
  className?: string;
}

/**
 * Đầu trang dùng chung cho khu giảng viên: tiêu đề + mô tả bên trái, nút bên phải. Trước đây mỗi trang tự dựng h1 và nút
 * nên nút chính khi có khi không, chỗ đặt mỗi trang một kiểu. Mobile: nút xuống hàng dưới tiêu đề và giãn đều bề ngang
 * (một nút thì full-width) cho dễ chạm.
 */
export function TeacherPageHeader({ title, description, actions, backHref, backLabel = "Quay lại", headingLevel: Heading = "h1", className }: TeacherPageHeaderProps) {
  return (
    <header className={cn("mb-6", className)}>
      {backHref && (
        <Link
          href={backHref}
          className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground sm:min-h-0"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {backLabel}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <Heading className="text-2xl font-bold text-foreground">{title}</Heading>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && (
          <div
            data-testid="teacher-page-header-actions"
            className="flex flex-wrap items-center gap-2 [&>*]:flex-1 sm:shrink-0 sm:flex-nowrap sm:[&>*]:flex-none"
          >
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
