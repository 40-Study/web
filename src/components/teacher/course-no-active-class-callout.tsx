"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClasses } from "@/hooks/queries/use-classes";
import { isClassArchived } from "@/lib/class-status";

/** Lớp học viên chọn được: đang hoạt động và chưa qua ngày kết thúc. */
const isOpenClass = (c: { status?: string | null; is_ended?: boolean }) => c.status === "active" && c.is_ended !== true;

/**
 * Nhắc giáo viên khi khoá chưa có lớp nào đang mở (học viên mua khoá phải chờ xếp lớp). Chỉ hiện sau khi
 * tải xong danh sách lớp; lỗi tải thì im lặng thay vì báo nhầm "chưa có lớp".
 */
export function CourseNoActiveClassCallout({ courseId, onOpenClasses }: { courseId: string; onOpenClasses: () => void }) {
  const { data: classes, isSuccess } = useClasses(courseId);
  if (!isSuccess || !classes || classes.some(isOpenClass)) return null;

  const hasDraft = classes.some((c) => !isClassArchived(c.status) && c.status !== "active");
  return (
    <div
      role="status"
      data-testid="course-no-active-class"
      className="flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
    >
      <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="flex-1">
        {hasDraft
          ? "Khoá học chưa có lớp nào đang mở — chỉ có lớp nháp, hãy kích hoạt để học viên chọn được."
          : "Khoá học chưa có lớp nào đang mở — học viên mua khoá sẽ phải chờ xếp lớp."}
      </p>
      <Button size="sm" onClick={onOpenClasses}>
        {hasDraft ? "Xem lớp nháp" : "Mở lớp đầu tiên"}
      </Button>
    </div>
  );
}
