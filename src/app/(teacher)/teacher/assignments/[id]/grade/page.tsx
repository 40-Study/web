"use client";

/** A4 — Chấm nhanh một bài tập: /teacher/assignments/[id]/grade (`?student=` mở thẳng bài của một học viên). */

import { PageHeaderSkeleton, SectionSkeleton } from "@/components/ui/page-skeletons";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ResourceLoadError,
  ResourceUnavailable,
  isInvalidResourceIdError,
  isResourceUnavailableError,
  unavailableStatus,
} from "@/components/common/resource-unavailable";
import { useAssignmentStats, useGradingQueueCount } from "@/hooks/queries/use-assignment-manage";
import { QuickGrade } from "@/components/teacher-assignments/quick-grade";
import { assignmentHref } from "@/components/teacher-assignments/assignment-manage-format";

export default function TeacherQuickGradePage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { data: stats, isLoading, error, refetch } = useAssignmentStats(id);
  const queueCount = useGradingQueueCount(id);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <PageHeaderSkeleton withAction={false} />
        <SectionSkeleton kind="detail" label="Đang tải bài tập" />
      </div>
    );
  }
  if (!stats) {
    if (error && !isResourceUnavailableError(error) && !isInvalidResourceIdError(error)) {
      return <ResourceLoadError resourceLabel="bài tập" onRetry={() => void refetch()} />;
    }
    return (
      <ResourceUnavailable
        status={unavailableStatus(error)}
        resourceLabel="bài tập"
        backHref="/teacher/assignments"
        backLabel="Về danh sách bài tập"
      />
    );
  }

  const a = stats.assignment;
  return (
    <div className="space-y-4">
      <nav aria-label="Đường dẫn" className="text-sm text-muted-foreground">
        <Link href="/teacher/assignments" className="hover:underline">
          Bài tập
        </Link>
        <span aria-hidden="true"> / </span>
        <Link href={assignmentHref(a.id)} className="hover:underline">
          {a.title}
        </Link>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">Chấm nhanh</span>
      </nav>
      <header>
        <h1 className="text-2xl font-bold">Chấm nhanh</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {a.title}
          {a.class_name ? ` · ${a.class_name}` : ""}
          {queueCount !== undefined && ` · còn ${queueCount} bài cần chấm hoặc chờ chốt`}
        </p>
      </header>
      <QuickGrade assignment={a} initialStudentId={searchParams.get("student")} />
    </div>
  );
}
