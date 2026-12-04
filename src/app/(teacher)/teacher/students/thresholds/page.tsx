"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ThresholdSettings } from "@/components/teacher/student-insights/threshold-settings";

/**
 * Ngưỡng cảnh báo "Học viên cần chú ý". `?class_id=` mở sẵn cấp lớp, thêm `&student_id=` mở cấp học viên (từ hồ sơ học
 * viên). Đọc URL một lần khi vào trang, không cần Suspense của useSearchParams.
 */
export default function TeacherAlertThresholdsPage() {
  const [initial, setInitial] = useState<{ classId?: string; studentId?: string } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setInitial({
      classId: params.get("class_id") ?? undefined,
      studentId: params.get("student_id") ?? undefined,
    });
  }, []);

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
      {initial && <ThresholdSettings initialClassId={initial.classId} initialStudentId={initial.studentId} />}
    </div>
  );
}
