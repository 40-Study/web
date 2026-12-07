"use client";

/**
 * "Sửa đề" — /teacher/assignments/[id]/edit. Đề bài dùng lại form giao bài ở chế độ sửa (PUT /assignments/:id, chỉ gửi trường
 * đã đổi); bài code có thêm bộ test (thêm / sửa / xoá từng test), bài trắc nghiệm có thêm bộ câu hỏi. Đọc GET /assignments/:id (giá trị hiện tại) và
 * GET /assignments/:id/stats (loại bài, lớp, số bài nộp để hỏi lại trước khi đổi phần ảnh hưởng tới chấm bài).
 */

import { PageHeaderSkeleton, SectionSkeleton } from "@/components/ui/page-skeletons";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  ResourceLoadError,
  ResourceUnavailable,
  isInvalidResourceIdError,
  isResourceUnavailableError,
  unavailableStatus,
} from "@/components/common/resource-unavailable";
import { useAssignmentStats, useUpdateAssignmentContent } from "@/hooks/queries/use-assignment-manage";
import { useAssignment } from "@/hooks/queries/use-assignments";
import { AssignmentQuizQuestions } from "@/components/teacher-assignments/edit/assignment-quiz-questions";
import { AssignmentTestCases } from "@/components/teacher-assignments/edit/assignment-test-cases";
import { STATUS_LABEL, assignmentHref, canWriteAssignment } from "@/components/teacher-assignments/assignment-manage-format";
import type { AssignmentEditPayload } from "@/services/assignment-manage.service";
import { AssignmentCreateFormCard, type AssignmentEditSaveResult } from "../../assignment-create-form-card";
import { resolveAssignmentKind } from "../../assignment-edit-kind";
import { mapEditError } from "../../assignment-edit-values";

export default function TeacherAssignmentEditPage() {
  const { id } = useParams<{ id: string }>();
  const statsQuery = useAssignmentStats(id);
  const detailQuery = useAssignment(id);
  const save = useUpdateAssignmentContent();

  if (statsQuery.isLoading || detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <PageHeaderSkeleton withAction={false} />
        <SectionSkeleton kind="detail" label="Đang tải bài tập" />
      </div>
    );
  }

  const stats = statsQuery.data;
  const detail = detailQuery.data;
  if (!stats || !detail) {
    const error = statsQuery.error ?? detailQuery.error;
    if (error && !isResourceUnavailableError(error) && !isInvalidResourceIdError(error)) {
      return (
        <ResourceLoadError
          resourceLabel="bài tập"
          onRetry={() => {
            void statsQuery.refetch();
            void detailQuery.refetch();
          }}
        />
      );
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
  const kind = resolveAssignmentKind(a.kind, detail.starter_code);
  const isCode = kind === "code";
  // Bộ test chỉ có nghĩa với bài code có ngôn ngữ chấm được.
  const showTestCases = isCode && (detail.language ?? []).length > 0;
  const canWrite = canWriteAssignment(a);

  const onSave = async (payload: AssignmentEditPayload): Promise<AssignmentEditSaveResult> => {
    try {
      const saved = await save.mutateAsync({ assignmentId: id, payload });
      toast.success("Đã lưu đề bài.");
      return { saved };
    } catch (error) {
      const mapped = mapEditError(error, payload);
      if (mapped.message) toast.error(mapped.message);
      return mapped;
    }
  };

  return (
    <div className="space-y-6">
      <nav aria-label="Đường dẫn" className="text-sm text-muted-foreground">
        <Link href="/teacher/assignments" className="hover:underline">
          Bài tập
        </Link>
        <span aria-hidden="true"> / </span>
        <Link href={assignmentHref(a.id)} className="hover:underline">
          {a.title}
        </Link>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">Sửa đề</span>
      </nav>

      <header>
        <h1 className="text-2xl font-bold">Sửa đề</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {[a.class_name, STATUS_LABEL[a.status] ?? a.status, stats.submitted_count > 0 ? `${stats.submitted_count} học viên đã nộp` : "Chưa có bài nộp"]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>

      {canWrite ? (
        <AssignmentCreateFormCard
          mode="edit"
          assignment={detail}
          isCode={isCode}
          submissionCount={stats.submitted_count}
          pending={save.isPending}
          cancelHref={assignmentHref(a.id)}
          onSave={onSave}
        />
      ) : (
        <div role="note" className="space-y-2 text-sm">
          <p className="text-muted-foreground">
            Bạn chỉ xem được bài này, không sửa được đề. Sửa đề dành cho giảng viên quản lý bài hoặc chủ tổ chức.
          </p>
          <Link href={assignmentHref(a.id)} className="text-primary-700 hover:underline dark:text-primary-300">
            Quay lại bài tập
          </Link>
        </div>
      )}

      {kind === "multiple_choice" && (
        <AssignmentQuizQuestions
          assignmentId={a.id}
          starterCode={detail.starter_code ?? ""}
          submissionCount={stats.submitted_count}
          readOnly={!canWrite}
        />
      )}

      {showTestCases && <AssignmentTestCases assignmentId={a.id} submissionCount={stats.submitted_count} readOnly={!canWrite} />}
    </div>
  );
}
