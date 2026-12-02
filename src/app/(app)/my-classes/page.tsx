"use client";

import { useMemo } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common/page-header";
import { QueryState } from "@/components/common/query-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ClassStudentCard } from "@/components/student/class-student-card";
import { useStudentClasses } from "@/components/student/class-student-data";
import { classUpcomingSessions, groupClassAssignments } from "@/components/student/class-student-model";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useMyAssignmentList } from "@/hooks/queries/use-my-assignment-list";
import { useVnNow } from "@/hooks/use-vn-now";
import { upcomingRange } from "@/lib/student-today-items";

/**
 * "Lớp của tôi" (học viên, chỉ đọc): mỗi lớp một thẻ với khoá, giảng viên, buổi tới và số bài cần làm.
 * Thời khoá biểu dùng chung khoảng hôm nay..+7 với trang chủ, bài tập dùng chung cache với /my-assignments.
 */
export default function MyClassesPage() {
  const { vnNow, realNow } = useVnNow();
  const { classes, isLoading, isError, hasData, retry } = useStudentClasses();
  const range = useMemo(() => upcomingRange(vnNow), [vnNow]);
  const timetable = useMyTimetableEntries(range);
  const assignments = useMyAssignmentList();

  const nextOf = (classId: string) =>
    timetable.data ? classUpcomingSessions(timetable.data.entries, timetable.data.cancelled ?? [], classId, vnNow)[0] : undefined;
  // Lớp có buổi sớm nhất lên đầu (lớp học hôm nay trước), lớp chưa có buổi trong 7 ngày xuống cuối.
  const startOf = (classId: string) => nextOf(classId)?.start.getTime() ?? Infinity;
  const active = classes.filter((c) => !c.isEnded).sort((a, b) => startOf(a.classId) - startOf(b.classId) || 0);
  const ended = classes.filter((c) => c.isEnded);

  const card = (item: (typeof classes)[number]) => (
    <li key={item.classId}>
      <ClassStudentCard
        item={item}
        vnNow={vnNow}
        scheduleKnown={timetable.data !== undefined}
        nextSession={nextOf(item.classId)}
        openAssignments={assignments.data ? groupClassAssignments(assignments.data, item.classId, realNow).todo.length : undefined}
      />
    </li>
  );

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-3 py-4 sm:px-4 lg:px-6">
      <PageHeader title="Lớp của tôi" description="Các lớp bạn đang học: lịch, bài tập, buổi live và chuyên cần của từng lớp." />
      <QueryState
        isLoading={isLoading}
        isError={isError}
        hasData={hasData}
        onRetry={retry}
        isEmpty={classes.length === 0}
        emptyTitle="Bạn chưa ở lớp nào."
        emptyDescription={
          <>
            Khoá học theo lớp sẽ hiện lớp ở đây sau khi bạn ghi danh. Xem{" "}
            <Link href="/my-courses" className="font-medium text-primary-600 hover:underline dark:text-primary-400">
              Khoá học của tôi
            </Link>
            .
          </>
        }
        loadingFallback={
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-44 rounded-xl" />
            ))}
          </div>
        }
      >
        <div className="space-y-6">
          {active.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Lớp đang học">
              {active.map(card)}
            </ul>
          )}
          {ended.length > 0 && (
            <section aria-labelledby="ended-classes" className="space-y-3">
              <h2 id="ended-classes" className="text-sm font-semibold text-muted-foreground">
                Lớp đã kết thúc ({ended.length})
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{ended.map(card)}</ul>
            </section>
          )}
        </div>
      </QueryState>
    </div>
  );
}
