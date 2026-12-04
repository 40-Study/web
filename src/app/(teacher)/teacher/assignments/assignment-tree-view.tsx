"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useMyCourses } from "@/hooks/queries/use-courses";
import {
  useAllAssignmentsByClass,
  useAssignmentsBySession,
  useCreateAssignment,
  usePublishAssignment,
  useUnpublishAssignment,
  useDeleteAssignment,
} from "@/hooks/queries/use-assignments";
import type { ApiCourse } from "@/services/course.service";
import type { AssignmentResponseDTO } from "@/services/assignment.service";
import { DeleteAssignmentDialog } from "./delete-assignment-dialog";
import { DUE_DATE_IN_PAST_MESSAGE, isDueDateInPast } from "./assignment-due-date";
import { orderAssignmentCourses } from "./assignment-course-order";
import { useAssignmentTargetSelection } from "./use-assignment-target-selection";
import { AssignmentCoursePickerCard } from "./assignment-course-picker-card";
import { AssignmentClassPickerCard, AssignmentSessionPickerCard } from "./assignment-class-session-picker-cards";
import { AssignmentTargetSummaryCard } from "./assignment-target-summary-card";
import { AssignmentCreateFormCard, type AssignmentFormValues } from "./assignment-create-form-card";
import { AssignmentListCard } from "./assignment-list-card";

const CLASS_WIDE_LABEL = "Không gắn buổi (cả lớp)";

/**
 * Cách xem phụ "Khoá → Lớp → Buổi" của tab "Tất cả bài tập" (trước đây là cả trang /teacher/assignments): chọn khoá, lớp,
 * buổi rồi giao / công bố / xoá bài. Link cũ `?courseId=&classId=` (trang lớp, trang bài học) mở thẳng cách xem này.
 */
export function AssignmentTreeView() {
  const { data: myCourses, isLoading: coursesLoading, isError: coursesError, error, refetch } = useMyCourses();
  const ordered = useMemo(() => orderAssignmentCourses((myCourses ?? []) as ApiCourse[]), [myCourses]);
  const target = useAssignmentTargetSelection(ordered);
  const { classId, sessionId, isClassWide, hasTarget } = target;

  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [pendingDelete, setPendingDelete] = useState<AssignmentResponseDTO | null>(null);

  // Buổi: GET /assignments?session_id=. Cả lớp: GET /classes/:id/assignments đọc hết các trang (bài gắn buổi cũng
  // mang class_id nên chiếm chỗ ở trang đầu), rồi chỉ giữ bài không gắn buổi nào.
  const bySession = useAssignmentsBySession(sessionId);
  const byClass = useAllAssignmentsByClass(isClassWide ? classId : "");
  const listQuery = isClassWide ? byClass : bySession;
  const assignments = useMemo(
    () => (isClassWide ? (byClass.data ?? []).filter((a) => !a.session_id) : bySession.data?.data ?? []),
    [isClassWide, byClass.data, bySession.data]
  );

  const createMutation = useCreateAssignment();
  const publishMutation = usePublishAssignment();
  const unpublishMutation = useUnpublishAssignment();
  const deleteMutation = useDeleteAssignment();
  const scope = { sessionId, classId };

  const stats = useMemo(() => {
    const published = assignments.filter((a) => a.is_published).length;
    return { total: assignments.length, published, draft: assignments.length - published };
  }, [assignments]);

  const sessionLabel = isClassWide ? CLASS_WIDE_LABEL : target.session?.title;
  const targetLabel = [target.course?.title, target.klass?.name, sessionLabel].map((v) => v ?? "Chưa chọn").join(" / ");

  const selectAndClear = (fn: (id: string) => void) => (id: string) => {
    fn(id);
    setSelectedAssignmentId("");
  };

  const handleCreate = (values: AssignmentFormValues, reset: () => void) => {
    if (!hasTarget) return;
    createMutation.mutate(
      // Bài luôn gửi đúng lớp đã chọn (buổi đã lọc theo lớp này), để bài nộp mở đúng sổ điểm của lớp.
      { ...scope, dto: { ...values, class_id: classId, session_id: isClassWide ? undefined : sessionId } },
      {
        onSuccess: (created) => {
          setSelectedAssignmentId(created.id);
          reset();
        },
      }
    );
  };

  const handleTogglePublish = (assignment: AssignmentResponseDTO) => {
    if (assignment.is_published) {
      unpublishMutation.mutate({ id: assignment.id, ...scope });
    } else if (isDueDateInPast(assignment.end_time)) {
      // Q4-T08: công bố bài đã quá hạn nộp -> học viên nhận bài quá hạn ngay; backend cũng chặn (ERR_DUE_DATE_IN_PAST).
      toast.error(`${DUE_DATE_IN_PAST_MESSAGE} Bài tập này đã quá hạn nộp nên không thể công bố.`);
    } else {
      publishMutation.mutate({ id: assignment.id, ...scope });
    }
  };

  const handleConfirmDelete = (assignment: AssignmentResponseDTO) => {
    deleteMutation.mutate(
      { id: assignment.id, ...scope },
      {
        onSuccess: () => {
          if (selectedAssignmentId === assignment.id) setSelectedAssignmentId("");
        },
        onSettled: () => setPendingDelete(null),
      }
    );
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Chọn khoá học → chọn lớp → chọn buổi học (hoặc giao cho cả lớp) → giao bài tập lập trình trực tiếp, bài tập về nhà
        hoặc dự án.
      </p>

      {/* Ba bước chọn nằm trên một hàng; phần quản lý bài tập chiếm cả hàng bên dưới để form không bị bóp (Q3-20). */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <AssignmentCoursePickerCard
          published={ordered.published}
          others={ordered.others}
          selectedId={target.courseId}
          onSelect={selectAndClear(target.selectCourse)}
          showUnpublished={target.showUnpublished}
          onToggleUnpublished={target.toggleUnpublished}
          loading={coursesLoading}
          isError={coursesError}
          hasData={!!myCourses}
          error={error}
          onRetry={() => refetch()}
        />
        <AssignmentClassPickerCard
          courseId={target.courseId}
          classes={target.classes}
          loading={target.classesLoading}
          loadFailed={target.classesError}
          error={target.classesErrorValue}
          onRetry={target.refetchClasses}
          prefillClassMissing={target.prefillClassMissing}
          selectedId={classId}
          onSelect={selectAndClear(target.selectClass)}
        />
        <AssignmentSessionPickerCard
          classId={classId}
          sessions={target.sessions}
          loading={target.sessionsLoading}
          selected={target.sessionChoice}
          onSelect={selectAndClear(target.selectSession)}
        />

        {/* `min-w-0`: cột lưới `1fr` mặc định không co nhỏ hơn nội dung (nút whitespace-nowrap) nên trang tràn ngang (Q2-07). */}
        <div className="min-w-0 space-y-4 lg:col-span-3">
          <AssignmentTargetSummaryCard
            courseTitle={target.course?.title}
            className={target.klass?.name}
            sessionLabel={sessionLabel}
            stats={stats}
          />
          <AssignmentCreateFormCard
            enabled={hasTarget}
            classWide={isClassWide}
            targetLabel={targetLabel}
            pending={createMutation.isPending}
            onCreate={handleCreate}
          />
          <AssignmentListCard
            hasTarget={hasTarget}
            classWide={isClassWide}
            assignments={assignments}
            loading={listQuery.isLoading}
            isError={listQuery.isError}
            selectedId={selectedAssignmentId}
            onSelect={setSelectedAssignmentId}
            onTogglePublish={handleTogglePublish}
            onDelete={setPendingDelete}
            togglePending={publishMutation.isPending || unpublishMutation.isPending}
            deletePending={deleteMutation.isPending}
          />
        </div>
      </div>
      <DeleteAssignmentDialog
        assignment={pendingDelete}
        pending={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
