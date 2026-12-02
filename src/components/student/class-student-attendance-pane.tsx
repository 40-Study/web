"use client";

import Link from "next/link";
import { AttendanceStats, summarizeAttendances } from "@/components/attendance/attendance-stats";
import { MyAttendanceCardList } from "@/components/attendance/my-attendance-card-list";
import { QueryState } from "@/components/common/query-state";
import { useAllMyAttendances } from "@/hooks/queries/use-sessions";
import { classAttendances } from "./class-student-model";

/**
 * Chuyên cần của MỘT lớp: số liệu + danh sách buổi đã điểm danh, lấy từ toàn bộ lịch sử `/me/attendances` (chung cache
 * với trang Chuyên cần), khớp theo `class_id` (backend cũ: theo tên lớp).
 */
export function ClassStudentAttendancePane({ classId, className }: { classId: string; className: string }) {
  const query = useAllMyAttendances();
  const records = classAttendances(query.data ?? [], { classId, className });

  return (
    <div className="space-y-5">
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        hasData={query.data !== undefined}
        onRetry={() => query.refetch()}
        isEmpty={records.length === 0}
        emptyTitle="Chưa có buổi nào được điểm danh ở lớp này."
        emptyDescription="Check-in trong giờ học để được ghi nhận có mặt."
      >
        <div className="space-y-5">
          <AttendanceStats summary={summarizeAttendances(records)} />
          <MyAttendanceCardList attendances={records} />
        </div>
      </QueryState>
      <Link
        href="/my-attendance"
        className="inline-flex min-h-[44px] items-center text-sm font-medium text-primary-600 hover:underline sm:min-h-0 dark:text-primary-400"
      >
        Toàn bộ lịch sử chuyên cần
      </Link>
    </div>
  );
}
