import { PageSkeleton } from "@/components/ui/page-skeletons";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Khung chờ của khu /org trong lúc kiểm quyền (thất bại đóng nên chưa dựng menu thật): thanh bên + thanh đầu + nội dung
 * giữ đúng bố cục khu quản lý tổ chức, thay cho màn tải toàn trang.
 */
export function OrgAreaLoadingSkeleton() {
  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 space-y-3 border-r border-border bg-card p-4 md:block" aria-hidden="true">
        <Skeleton variant="text" className="h-3 w-24" />
        <Skeleton className="h-6 w-40" />
        <div className="space-y-2 pt-4">
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 items-center justify-between border-b border-border bg-card px-4 md:px-6" aria-hidden="true">
          <Skeleton className="h-5 w-40" />
          <Skeleton variant="circular" className="size-8" />
        </div>
        <div className="mx-auto w-full max-w-7xl flex-1">
          <PageSkeleton kind="table" withStats label="Đang kiểm tra quyền" />
        </div>
      </div>
    </div>
  );
}
