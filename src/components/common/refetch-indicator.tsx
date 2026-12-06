import { Loader2 } from "lucide-react";

/**
 * Dòng báo "đang cập nhật" nhỏ cho danh sách giữ dữ liệu cũ (`placeholderData: keepPreviousData`)
 * trong lúc tải trang/bộ lọc mới: nội dung không bị thay bằng khung chờ nhưng vẫn có tín hiệu đang tải.
 */
export function RefetchIndicator({ active }: { active?: boolean }) {
  if (!active) return null;
  return (
    <p role="status" aria-live="polite" className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
      Đang cập nhật…
    </p>
  );
}
