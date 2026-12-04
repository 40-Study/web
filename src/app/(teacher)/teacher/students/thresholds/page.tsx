"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SessionPendingSkeleton } from "@/components/guards/session-pending-skeleton";
import { ThresholdSettings } from "@/components/teacher/student-insights/threshold-settings";

function ThresholdSettingsFromUrl() {
  const params = useSearchParams();
  return (
    <ThresholdSettings
      initialClassId={params.get("class_id") ?? undefined}
      initialStudentId={params.get("student_id") ?? undefined}
    />
  );
}

/**
 * Ngưỡng cảnh báo "Học viên cần chú ý". `?class_id=` mở sẵn cấp lớp, thêm `&student_id=` mở cấp học viên (từ hồ sơ học
 * viên).
 */
export default function TeacherAlertThresholdsPage() {
  return (
    <div>
      <nav aria-label="Đường dẫn" className="mb-2 text-[13px] text-muted-foreground">
        <Link href="/teacher/students" className="hover:underline">
          Học viên
        </Link>{" "}
        / <span aria-current="page">Ngưỡng cảnh báo</span>
      </nav>
      <div className="mb-5">
        <h1 className="text-2xl font-bold">Ngưỡng cảnh báo</h1>
        <p className="mt-1 text-sm text-muted-foreground">Khi nào một học viên được đưa vào danh sách “Cần chú ý”.</p>
      </div>
      <Suspense fallback={<SessionPendingSkeleton />}>
        <ThresholdSettingsFromUrl />
      </Suspense>
    </div>
  );
}
