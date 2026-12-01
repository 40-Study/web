"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClasses } from "@/hooks/queries/use-classes";
import { isClassArchived } from "@/lib/class-status";
import { normalizeDeliveryMode } from "@/lib/course-delivery-mode";

/** Lớp học viên chọn được: đang hoạt động và chưa qua ngày kết thúc. */
const isOpenClass = (c: { status?: string | null; is_ended?: boolean }) => c.status === "active" && c.is_ended !== true;

interface CourseNoActiveClassCalloutProps {
  courseId: string;
  onOpenClasses: () => void;
  /** Hình thức học của khoá: chỉ khoá học theo lớp (`cohort`) cần lớp mở; khoá tự học không có lớp là bình thường. Vắng = tự học. */
  deliveryMode?: string | null;
  /** Số học viên đang chờ khai giảng (chỉ phản hồi dành cho giáo viên có trường này). */
  intakeSubscriberCount?: number | null;
}

/**
 * Nhắc giáo viên khi khoá HỌC THEO LỚP chưa có lớp nào đang mở (học viên không mua được, chỉ đăng ký chờ khai giảng) kèm số
 * người đang chờ. Khoá tự học không hiện. Chỉ hiện sau khi tải xong danh sách lớp; lỗi tải thì im lặng thay vì báo nhầm "chưa có lớp".
 */
export function CourseNoActiveClassCallout({
  courseId,
  onOpenClasses,
  deliveryMode,
  intakeSubscriberCount,
}: CourseNoActiveClassCalloutProps) {
  const { data: classes, isSuccess } = useClasses(courseId);
  if (normalizeDeliveryMode(deliveryMode) !== "cohort") return null;
  if (!isSuccess || !classes || classes.some(isOpenClass)) return null;

  const hasDraft = classes.some((c) => !isClassArchived(c.status) && c.status !== "active");
  const waiting = intakeSubscriberCount && intakeSubscriberCount > 0 ? intakeSubscriberCount : 0;
  return (
    <div
      role="status"
      data-testid="course-no-active-class"
      className="flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
    >
      <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="flex-1 space-y-1">
        <p>
          {hasDraft
            ? "Khoá học chưa có lớp nào đang mở — chỉ có lớp nháp, hãy kích hoạt để học viên chọn được."
            : "Khoá học chưa có lớp nào đang mở — học viên chưa mua được khoá cho tới khi bạn mở lớp."}
        </p>
        {waiting > 0 && (
          <p data-testid="course-intake-waiting" className="font-medium">
            {waiting} học viên đang chờ khai giảng
          </p>
        )}
      </div>
      <Button size="sm" onClick={onOpenClasses}>
        {hasDraft ? "Xem lớp nháp" : "Mở lớp đầu tiên"}
      </Button>
    </div>
  );
}
