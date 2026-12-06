import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Bộ khung chờ dùng chung cho trang và từng khu vực dữ liệu.
 *
 * Mục tiêu: lúc dữ liệu đang tải lần đầu, người dùng thấy đúng hình dạng nội
 * dung sắp hiện (tiêu đề, thẻ số liệu, lưới thẻ, bảng, danh sách) thay vì màn
 * trống hoặc trạng thái "chưa có dữ liệu" nháy lên rồi biến mất. Mỗi khung có
 * `role="status"` + chữ ẩn cho trình đọc màn hình.
 */

interface BusyRegionProps {
  label?: string;
  className?: string;
  children: React.ReactNode;
}

function BusyRegion({ label = "Đang tải", className, children }: BusyRegionProps) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}…</span>
      {children}
    </div>
  );
}

export function PageHeaderSkeleton({ withAction = true, className }: { withAction?: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4", className)} aria-hidden="true">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56 max-w-[70vw]" />
        <Skeleton variant="text" className="w-80 max-w-[80vw]" />
      </div>
      {withAction && <Skeleton className="h-9 w-32" />}
    </div>
  );
}

export function StatCardsSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-4", className)} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-3 rounded-xl border bg-card p-4">
          <Skeleton variant="text" className="w-24" />
          <Skeleton className="h-7 w-16" />
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({
  count = 6,
  withImage = true,
  className,
}: {
  count?: number;
  withImage?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", className)} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border bg-card">
          {withImage && <Skeleton className="aspect-video w-full rounded-none" />}
          <div className="space-y-2 p-4">
            <Skeleton variant="text" className="w-3/4" />
            <Skeleton variant="text" className="w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({
  rows = 6,
  columns = 4,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div className={cn("overflow-hidden rounded-xl border bg-card", className)} aria-hidden="true">
      <div className="flex gap-4 border-b bg-muted/40 px-4 py-3">
        {Array.from({ length: columns }, (_, c) => (
          <Skeleton key={c} variant="text" className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-4 border-b px-4 py-3 last:border-b-0">
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} variant="text" className={cn("flex-1", c === 0 && "max-w-[40%]")} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({
  rows = 5,
  withAvatar = true,
  className,
}: {
  rows?: number;
  withAvatar?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("space-y-3", className)} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg border bg-card p-3">
          {withAvatar && <Skeleton variant="circular" className="size-10 shrink-0" />}
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton variant="text" className="w-2/5" />
            <Skeleton variant="text" className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("grid gap-6 lg:grid-cols-3", className)} aria-hidden="true">
      <div className="space-y-4 lg:col-span-2">
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton variant="text" className="w-full" />
        <Skeleton variant="text" className="w-5/6" />
        <Skeleton variant="text" className="w-2/3" />
      </div>
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <Skeleton variant="text" className="w-1/2" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    </div>
  );
}

type SectionKind = "cards" | "table" | "list" | "stats" | "detail";

/** Khung chờ cho một khu vực dữ liệu bên trong trang (đã có tiêu đề trang thật). */
export function SectionSkeleton({
  kind = "list",
  label,
  className,
  count,
}: {
  kind?: SectionKind;
  label?: string;
  className?: string;
  count?: number;
}) {
  return (
    <BusyRegion label={label} className={className}>
      {kind === "cards" && <CardGridSkeleton count={count} />}
      {kind === "table" && <TableSkeleton rows={count} />}
      {kind === "list" && <ListSkeleton rows={count} />}
      {kind === "stats" && <StatCardsSkeleton count={count} />}
      {kind === "detail" && <DetailSkeleton />}
    </BusyRegion>
  );
}

/** Khung chờ cả trang: tiêu đề + nội dung chính. Dùng cho `loading.tsx` và lần tải đầu của trang client. */
export function PageSkeleton({
  kind = "cards",
  withStats = false,
  label,
  className,
}: {
  kind?: SectionKind;
  withStats?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <BusyRegion label={label} className={cn("space-y-6 p-4 md:p-6", className)}>
      <PageHeaderSkeleton />
      {withStats && <StatCardsSkeleton />}
      {kind === "cards" && <CardGridSkeleton />}
      {kind === "table" && <TableSkeleton />}
      {kind === "list" && <ListSkeleton />}
      {kind === "stats" && <StatCardsSkeleton />}
      {kind === "detail" && <DetailSkeleton />}
    </BusyRegion>
  );
}
