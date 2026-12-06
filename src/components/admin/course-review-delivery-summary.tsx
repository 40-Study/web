"use client";

import { useQueries } from "@tanstack/react-query";
import { useClasses } from "@/hooks/queries/use-classes";
import { sessionKeys } from "@/hooks/queries/use-sessions";
import { sessionService } from "@/services/session.service";
import { DELIVERY_MODE_LABELS, isCohortCourse, normalizeDeliveryMode } from "@/lib/course-delivery-mode";

function Info({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="rounded-lg bg-muted/50 px-3 py-2" data-testid={testId}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

/**
 * Hình thức học của khoá đang chờ duyệt; khoá học theo lớp kèm số lớp và số lớp đã có lịch học tuần (GET
 * /courses/:id/classes và GET /classes/:id/schedules, admin đều đọc được). Khoá cohort chưa lớp nào hoặc lớp chưa
 * có lịch là điều admin cần biết trước khi duyệt, vì học viên mua xong sẽ không có buổi để học.
 */
export function CourseReviewDeliverySummary({ courseId, deliveryMode }: { courseId: string; deliveryMode?: string | null }) {
  const mode = normalizeDeliveryMode(deliveryMode);
  const cohort = isCohortCourse(mode);
  const classes = useClasses(courseId, { enabled: cohort });
  const classIds = (cohort ? classes.data : null)?.map((c) => c.id) ?? [];
  const schedules = useQueries({
    queries: classIds.map((id) => ({
      queryKey: sessionKeys.schedules(id),
      queryFn: () => sessionService.getSchedules(id),
    })),
  });

  let classLabel = "Đang tải…";
  if (classes.isError) classLabel = "Không tải được danh sách lớp";
  else if (classes.data) {
    const total = classIds.length;
    const settled = schedules.every((q) => !q.isLoading);
    const withSchedule = schedules.filter((q) => (q.data?.length ?? 0) > 0).length;
    const scheduleFailed = schedules.some((q) => q.isError);
    classLabel =
      total === 0
        ? "Chưa có lớp nào"
        : `${total} lớp${scheduleFailed ? " (không tải được lịch học)" : settled ? `, ${withSchedule} lớp đã có lịch học` : ""}`;
  }

  return (
    <>
      <Info label="Hình thức học" value={DELIVERY_MODE_LABELS[mode]} testId="course-delivery-mode" />
      {cohort && <Info label="Lớp học" value={classLabel} testId="course-class-summary" />}
    </>
  );
}
