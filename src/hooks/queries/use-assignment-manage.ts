/**
 * React Query cho "Quản lý bài tập của giảng viên" (việc cần làm, danh sách có lọc, chi tiết bài, thao tác hàng loạt).
 * Hook ghi KHÔNG tự hiện toast: kết quả mỗi thao tác khác nhau (bỏ qua ai, vì sao, cooldown tới khi nào) nên màn hình tự
 * nói qua toast + vùng aria-live. Sau mọi thao tác ghi, làm mới cả nhóm khoá `assignment-manage` (việc cần làm, badge,
 * danh sách, chi tiết) vì một thao tác đổi số liệu ở nhiều nơi.
 */

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import {
  assignmentManageService,
  type AssignmentEditPayload,
  type DuplicateAssignmentInput,
  type ExtensionStatus,
  type FinalizeMode,
  type ManageScope,
  type RosterStateFilter,
  type TeacherAssignmentListParams,
  type TestCaseUpdatePayload,
} from "@/services/assignment-manage.service";
import type { CreateTestCaseDTO } from "@/services/assignment.service";
import { gradeService } from "@/services/grade.service";
import { gradeTitleFor, GRADE_MAX_SCORE } from "@/lib/submission-grading";
import { assignmentKeys } from "./use-assignments";
import { gradeKeys } from "./use-grades";
import { submissionKeys } from "./use-submissions";
import { useAuthStore } from "@/stores/auth.store";
import { mapOrgRoleToSystemRole } from "@/lib/role-resolution";
import { normalizeRole } from "@/lib/routes";
import { useActiveOrgRole, useOrgPermissions } from "@/hooks/queries/use-org-permissions";

export const assignmentManageKeys = {
  all: ["assignment-manage"] as const,
  todo: (scope: ManageScope) => [...assignmentManageKeys.all, "todo", scope] as const,
  todoCount: (scope: ManageScope) => [...assignmentManageKeys.all, "todo-count", scope] as const,
  list: (params: TeacherAssignmentListParams) => [...assignmentManageKeys.all, "list", params] as const,
  stats: (id: string) => [...assignmentManageKeys.all, "stats", id] as const,
  roster: (id: string, state: RosterStateFilter, page: number, pageSize: number) =>
    [...assignmentManageKeys.all, "roster", id, state, page, pageSize] as const,
  reminders: (id: string) => [...assignmentManageKeys.all, "reminders", id] as const,
  extensions: (id: string, status?: ExtensionStatus) =>
    [...assignmentManageKeys.all, "extensions", id, status ?? "all"] as const,
};

/** Badge làm mới mỗi phút; backend cache 30 giây nên gọi dày hơn cũng không mới hơn. */
export const TODO_COUNT_REFETCH_MS = 60_000;

/** Vai giảng viên THẬT (cùng cách quy vai tổ chức với menu): vai khác không gọi API badge. */
export function useIsTeacherRole(): boolean {
  const { activeRole, roles } = useAuthStore();
  return normalizeRole(mapOrgRoleToSystemRole(activeRole, roles ?? []) ?? activeRole) === "TEACHER";
}

/**
 * Có được bật "Toàn tổ chức" (`scope=org`) không. Khu /teacher chỉ cho vai TEACHER nên điều kiện là: vai đang dùng thuộc một
 * tổ chức (`active_org_id` trong token) mà người dùng là chủ (`ORG_OWNER`), hoặc giữ ORG_ASSIGNMENTS_MANAGE / ORG_CLASSES_VIEW ở
 * tổ chức đó (GD0: quản trị tổ chức, giáo vụ). Đây chỉ là điều kiện hiện nút: backend kiểm lại trong DB và trả 403 nếu sai,
 * lúc đó trang quay về "Của tôi".
 */
export function useCanUseOrgScope(): boolean {
  const roles = useAuthStore((s) => s.roles);
  // Tổ chức và khoá cache quyền cùng lấy từ activeUnifiedRole (useActiveOrgRole), như cổng /org.
  const { orgId } = useActiveOrgRole();
  const { hasAny } = useOrgPermissions({ enabled: !!orgId });
  if (!orgId) return false;
  const isOwner = (roles ?? []).some((r) => r.organization_id === orgId && normalizeRole(r.role_name) === "ORG_OWNER");
  return isOwner || hasAny(["ORG_ASSIGNMENTS_MANAGE", "ORG_CLASSES_VIEW"]);
}

export function useTeacherTodo(scope: ManageScope) {
  return useQuery({
    queryKey: assignmentManageKeys.todo(scope),
    queryFn: () => assignmentManageService.getTodo({ scope }),
  });
}

/**
 * `poll`: chỉ badge menu làm mới định kỳ; nơi khác đọc cùng khoá cache (không thêm một bộ đếm giờ thứ hai cho cùng dữ liệu).
 */
export function useTeacherTodoCount(enabled: boolean, scope: ManageScope = "me", options: { poll?: boolean } = {}) {
  const poll = options.poll ?? true;
  return useQuery({
    queryKey: assignmentManageKeys.todoCount(scope),
    queryFn: () => assignmentManageService.getTodoCount(scope),
    enabled,
    refetchInterval: enabled && poll ? TODO_COUNT_REFETCH_MS : false,
    staleTime: 30_000,
  });
}

export function useTeacherAssignmentList(params: TeacherAssignmentListParams) {
  return useQuery({
    queryKey: assignmentManageKeys.list(params),
    queryFn: () => assignmentManageService.list(params),
    placeholderData: keepPreviousData,
  });
}

export function useAssignmentStats(id: string) {
  return useQuery({
    queryKey: assignmentManageKeys.stats(id),
    queryFn: () => assignmentManageService.getStats(id),
    enabled: !!id,
  });
}

export function useAssignmentRoster(id: string, state: RosterStateFilter = "all", page = 1, pageSize = 50) {
  return useQuery({
    queryKey: assignmentManageKeys.roster(id, state, page, pageSize),
    queryFn: () => assignmentManageService.getRoster(id, { state, page, page_size: pageSize }),
    enabled: !!id,
    placeholderData: keepPreviousData,
  });
}

/**
 * Số bài còn phải chấm của một bài = chờ chốt + cần chấm tay (tự luận), lấy từ `counts` của roster (trang 1 dòng). Thống kê
 * (`/stats`) chỉ có số chờ chốt nên bài tự luận sẽ hiện 0 nếu chỉ đọc từ đó.
 */
export function useGradingQueueCount(id: string): number | undefined {
  const { data } = useAssignmentRoster(id, "awaiting_finalization", 1, 1);
  if (!data) return undefined;
  return (data.counts.awaiting_finalization ?? 0) + (data.counts.needs_manual_grading ?? 0);
}

/** Hàng chờ chấm nhanh: roster theo đúng trạng thái đang lọc, nạp thêm từng trang. */
export function useAssignmentRosterPages(id: string, state: RosterStateFilter, pageSize = 50) {
  return useInfiniteQuery({
    queryKey: [...assignmentManageKeys.all, "roster", id, state, "pages", pageSize] as const,
    queryFn: ({ pageParam }) => assignmentManageService.getRoster(id, { state, page: pageParam, page_size: pageSize }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.page_size < last.total ? last.page + 1 : undefined),
    enabled: !!id,
  });
}

export function useAssignmentReminders(id: string, enabled = true) {
  return useQuery({
    queryKey: assignmentManageKeys.reminders(id),
    queryFn: () => assignmentManageService.getReminders(id),
    enabled: !!id && enabled,
  });
}

export function useAssignmentExtensionRequests(id: string, enabled = true) {
  return useQuery({
    queryKey: assignmentManageKeys.extensions(id),
    queryFn: () => assignmentManageService.listExtensionRequests(id),
    enabled: !!id && enabled,
  });
}

function useInvalidateManage() {
  const qc = useQueryClient();
  return (assignmentId?: string) => {
    qc.invalidateQueries({ queryKey: assignmentManageKeys.all });
    if (assignmentId) {
      qc.invalidateQueries({ queryKey: assignmentKeys.detail(assignmentId) });
      qc.invalidateQueries({ queryKey: submissionKeys.byAssignment(assignmentId) });
    }
  };
}

/** Thao tác đổi sổ điểm (chốt, cho 0, gỡ 0): làm mới thêm sổ điểm mọi lớp đang mở. */
function useInvalidateGrades() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: gradeKeys.all });
}

export function useRemindAssignment() {
  const invalidate = useInvalidateManage();
  return useMutation({
    mutationFn: (v: { assignmentId: string; studentIds?: string[]; message?: string }) =>
      assignmentManageService.remind(v.assignmentId, {
        ...(v.studentIds && v.studentIds.length > 0 ? { student_ids: v.studentIds } : {}),
        ...(v.message ? { message: v.message } : {}),
      }),
    onSettled: (_d, _e, v) => invalidate(v.assignmentId),
  });
}

export function useFinalizeAssignmentGrades() {
  const invalidate = useInvalidateManage();
  const invalidateGrades = useInvalidateGrades();
  return useMutation({
    mutationFn: (v: { assignmentId: string; mode?: FinalizeMode; studentIds?: string[]; dryRun: boolean }) =>
      assignmentManageService.finalizeGrades(v.assignmentId, {
        ...(v.mode ? { mode: v.mode } : {}),
        ...(v.studentIds && v.studentIds.length > 0 ? { student_ids: v.studentIds } : {}),
        dry_run: v.dryRun,
      }),
    onSuccess: (_d, v) => {
      if (v.dryRun) return;
      invalidate(v.assignmentId);
      invalidateGrades();
    },
  });
}

export function useZeroGrades() {
  const invalidate = useInvalidateManage();
  const invalidateGrades = useInvalidateGrades();
  return useMutation({
    mutationFn: (v: { assignmentId: string; studentIds?: string[] }) =>
      assignmentManageService.zeroGrades(v.assignmentId, v.studentIds && v.studentIds.length > 0 ? { student_ids: v.studentIds } : {}),
    onSuccess: (_d, v) => {
      invalidate(v.assignmentId);
      invalidateGrades();
    },
  });
}

/**
 * Hoàn tác "Cho 0 điểm" từ nút trong toast: gọi thẳng service (không qua useMutation của dòng), vì sau khi cho 0 dòng việc
 * cần làm có thể biến mất khi danh sách tải lại — callback của mutation gắn với component đã gỡ sẽ không chạy nữa.
 */
export function useUndoZeroGradesNow() {
  const qc = useQueryClient();
  return async (assignmentId: string, studentIds: string[]) => {
    const result = await assignmentManageService.undoZeroGrades(assignmentId, studentIds);
    qc.invalidateQueries({ queryKey: assignmentManageKeys.all });
    qc.invalidateQueries({ queryKey: assignmentKeys.detail(assignmentId) });
    qc.invalidateQueries({ queryKey: gradeKeys.all });
    return result;
  };
}

export function useUndoZeroGrades() {
  const invalidate = useInvalidateManage();
  const invalidateGrades = useInvalidateGrades();
  return useMutation({
    mutationFn: (v: { assignmentId: string; studentIds: string[] }) =>
      assignmentManageService.undoZeroGrades(v.assignmentId, v.studentIds),
    onSuccess: (_d, v) => {
      invalidate(v.assignmentId);
      invalidateGrades();
    },
  });
}

export function useExtendAssignment() {
  const invalidate = useInvalidateManage();
  return useMutation({
    mutationFn: (v: { assignmentId: string; endTime: string }) => assignmentManageService.extend(v.assignmentId, v.endTime),
    onSuccess: (_d, v) => invalidate(v.assignmentId),
  });
}

export function useCloseAssignment() {
  const invalidate = useInvalidateManage();
  return useMutation({
    mutationFn: (assignmentId: string) => assignmentManageService.close(assignmentId),
    onSuccess: (_d, id) => invalidate(id),
  });
}

export function useReopenAssignment() {
  const invalidate = useInvalidateManage();
  return useMutation({
    mutationFn: (assignmentId: string) => assignmentManageService.reopen(assignmentId),
    onSuccess: (_d, id) => invalidate(id),
  });
}

export function useDuplicateAssignment() {
  const invalidate = useInvalidateManage();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { assignmentId: string; input: DuplicateAssignmentInput }) =>
      assignmentManageService.duplicate(v.assignmentId, v.input),
    onSuccess: (_d, v) => {
      invalidate();
      qc.invalidateQueries({ queryKey: assignmentKeys.byClass(v.input.class_id) });
    },
  });
}

export function useRegradeAssignment() {
  const invalidate = useInvalidateManage();
  return useMutation({
    mutationFn: (assignmentId: string) => assignmentManageService.regrade(assignmentId),
    onSuccess: (_d, id) => invalidate(id),
  });
}

export function useDecideExtension() {
  const invalidate = useInvalidateManage();
  return useMutation({
    mutationFn: (v: { requestId: string; assignmentId: string; approve: boolean; approvedUntil?: string; note?: string }) =>
      v.approve
        ? assignmentManageService.approveExtension(v.requestId, {
            ...(v.approvedUntil ? { approved_until: v.approvedUntil } : {}),
            ...(v.note ? { note: v.note } : {}),
          })
        : assignmentManageService.rejectExtension(v.requestId, v.note ? { note: v.note } : {}),
    onSettled: (_d, _e, v) => invalidate(v.assignmentId),
  });
}

/** Điểm nhập theo thang 10 → thang của bản ghi điểm (cột sổ điểm có thể dùng thang khác), làm tròn 2 chữ số như backend. */
export function rescaleFromTen(scoreOnTen: number, max: number | undefined | null): number {
  const m = max && max > 0 ? max : GRADE_MAX_SCORE;
  return Math.round(((scoreOnTen * m) / 10) * 100) / 100;
}

export interface SaveFinalGradeInput {
  assignmentId: string;
  assignmentTitle: string;
  assignmentType: string;
  classId: string;
  studentId: string;
  /** Điểm đã có (từ roster) hoặc vừa tạo ở lần lưu trước mà bước chốt lỗi: khi có thì chỉ PUT, không POST lần nữa. */
  gradeId?: string;
  gradeMaxScore?: number;
  /** Điểm giảng viên nhập, LUÔN theo thang 10. */
  scoreOnTen: number;
  /** undefined = không đổi nhận xét (không gửi trường này). */
  feedback?: string;
  /** Giữ nguyên điểm máy chấm gợi ý, không nhận xét, chưa có điểm: chốt qua finalize-grades (cùng luật chốt hàng loạt). */
  useFinalize?: boolean;
  /** Gọi ngay khi POST tạo điểm thành công (trước bước chốt) để lần thử lại dùng PUT. */
  onCreated?: (gradeId: string, maxScore: number) => void;
}

/**
 * Chấm nhanh (A4): lưu điểm + nhận xét rồi chốt (`is_final=true`) trong sổ điểm lớp. Gọi thẳng service để chỉ có MỘT toast do
 * màn hình hiện. Sau khi lưu chỉ làm mới roster / thống kê của bài, việc cần làm, badge và sổ điểm của đúng lớp đó.
 */
export function useSaveFinalGrade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: SaveFinalGradeInput) => {
      if (v.useFinalize && !v.gradeId) {
        const r = await assignmentManageService.finalizeGrades(v.assignmentId, {
          mode: "auto_graded",
          student_ids: [v.studentId],
          dry_run: false,
        });
        if (r.finalized === 0) {
          const reason = r.skipped[0]?.reason;
          throw new Error(`Chưa chốt được điểm${reason ? ` (${FINALIZE_SKIP_TEXT[reason] ?? reason})` : ""}. Hãy nhập điểm rồi lưu lại.`);
        }
        return;
      }
      const feedback = v.feedback !== undefined ? { feedback: v.feedback } : {};
      if (v.gradeId) {
        await gradeService.updateGrade(v.gradeId, { score: rescaleFromTen(v.scoreOnTen, v.gradeMaxScore), is_final: true, ...feedback });
        return;
      }
      const created = await gradeService.createGrade(v.classId, {
        student_id: v.studentId,
        grade_type: v.assignmentType === "project" ? "project" : "assignment",
        title: gradeTitleFor(v.assignmentTitle),
        score: v.scoreOnTen,
        max_score: GRADE_MAX_SCORE,
        assignment_id: v.assignmentId,
        ...(v.feedback ? { feedback: v.feedback } : {}),
      });
      const max = created.max_score && created.max_score > 0 ? created.max_score : GRADE_MAX_SCORE;
      v.onCreated?.(created.id, max);
      // Điểm gắn vào cột có thang khác 10: đổi điểm sang thang của cột rồi mới chốt.
      await gradeService.updateGrade(
        created.id,
        max === GRADE_MAX_SCORE ? { is_final: true } : { score: rescaleFromTen(v.scoreOnTen, max), is_final: true }
      );
    },
    onSettled: (_d, _e, v) => {
      qc.invalidateQueries({ queryKey: [...assignmentManageKeys.all, "roster", v.assignmentId] });
      qc.invalidateQueries({ queryKey: assignmentManageKeys.stats(v.assignmentId) });
      qc.invalidateQueries({ queryKey: [...assignmentManageKeys.all, "todo"] });
      qc.invalidateQueries({ queryKey: [...assignmentManageKeys.all, "todo-count"] });
      qc.invalidateQueries({ queryKey: [...assignmentManageKeys.all, "list"] });
      qc.invalidateQueries({ queryKey: gradeKeys.book(v.classId) });
      qc.invalidateQueries({ queryKey: [...gradeKeys.all, "student", v.classId] });
    },
  });
}

const FINALIZE_SKIP_TEXT: Record<string, string> = {
  not_auto_graded: "bài cần chấm tay",
  not_graded_yet: "bài đang chấm hoặc lỗi chấm",
  already_final: "đã chốt từ trước",
  departed: "học viên đã rời lớp",
  column_conflict: "trùng cột sổ điểm",
  column_ambiguous: "nhiều cột sổ điểm cùng tên",
};

export function usePublishDraft() {
  const invalidate = useInvalidateManage();
  return useMutation({
    mutationFn: (assignmentId: string) => assignmentManageService.publish(assignmentId),
    onSuccess: (_d, id) => invalidate(id),
  });
}

// ─── Sửa đề (backend #253) ─────────────────────────────────────────────────

/** Bộ test kể cả test ẩn (màn sửa đề); khoá nằm dưới `assignmentKeys.testCases(id)` để mọi thao tác ghi làm mới cùng lúc. */
export function useAssignmentEditTestCases(id: string, enabled = true) {
  return useQuery({
    queryKey: [...assignmentKeys.testCases(id), "with-hidden"] as const,
    queryFn: () => assignmentManageService.getTestCases(id),
    enabled: !!id && enabled,
  });
}

/**
 * Sau khi sửa đề / test case: làm mới đúng chi tiết + bộ test của bài, danh sách theo lớp / buổi, nhóm `assignment-manage`
 * (việc cần làm, badge, danh sách, thống kê, roster) và bài nộp của bài (đổi test thì chấm lại). Không làm mới chi tiết bài khác.
 */
function useInvalidateAssignmentEdit() {
  const qc = useQueryClient();
  return (assignmentId: string) => {
    qc.invalidateQueries({ queryKey: assignmentKeys.detail(assignmentId) });
    qc.invalidateQueries({ queryKey: assignmentKeys.testCases(assignmentId) });
    qc.invalidateQueries({ queryKey: [...assignmentKeys.all, "class"] });
    qc.invalidateQueries({ queryKey: [...assignmentKeys.all, "session"] });
    qc.invalidateQueries({ queryKey: assignmentManageKeys.all });
    qc.invalidateQueries({ queryKey: submissionKeys.byAssignment(assignmentId) });
  };
}

export function useUpdateAssignmentContent() {
  const invalidate = useInvalidateAssignmentEdit();
  return useMutation({
    mutationFn: (v: { assignmentId: string; payload: AssignmentEditPayload }) =>
      assignmentManageService.update(v.assignmentId, v.payload),
    onSuccess: (_d, v) => invalidate(v.assignmentId),
  });
}

export function useCreateAssignmentTestCase() {
  const invalidate = useInvalidateAssignmentEdit();
  return useMutation({
    mutationFn: (v: { assignmentId: string; body: CreateTestCaseDTO }) => assignmentManageService.createTestCase(v.assignmentId, v.body),
    onSuccess: (_d, v) => invalidate(v.assignmentId),
  });
}

export function useUpdateAssignmentTestCase() {
  const invalidate = useInvalidateAssignmentEdit();
  return useMutation({
    mutationFn: (v: { assignmentId: string; testCaseId: string; body: TestCaseUpdatePayload }) =>
      assignmentManageService.updateTestCase(v.assignmentId, v.testCaseId, v.body),
    onSuccess: (_d, v) => invalidate(v.assignmentId),
  });
}

export function useDeleteAssignmentTestCase() {
  const invalidate = useInvalidateAssignmentEdit();
  return useMutation({
    mutationFn: (v: { assignmentId: string; testCaseId: string }) => assignmentManageService.deleteTestCase(v.assignmentId, v.testCaseId),
    onSuccess: (_d, v) => invalidate(v.assignmentId),
  });
}

/**
 * Xoá bài: làm mới các danh sách và sổ điểm. Không đụng khoá chi tiết / thống kê của bài vừa xoá lúc trang chi tiết còn gắn
 * (gọi lại sẽ thành 404, nháy trang "không xem được"): nơi gọi bỏ chúng bằng `removeDeletedAssignmentQueries` SAU khi rời trang.
 */
export function useDeleteManagedAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (assignmentId: string) => assignmentManageService.remove(assignmentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...assignmentManageKeys.all, "todo"] });
      qc.invalidateQueries({ queryKey: [...assignmentManageKeys.all, "todo-count"] });
      qc.invalidateQueries({ queryKey: [...assignmentManageKeys.all, "list"] });
      qc.invalidateQueries({ queryKey: [...assignmentKeys.all, "class"] });
      qc.invalidateQueries({ queryKey: [...assignmentKeys.all, "session"] });
      qc.invalidateQueries({ queryKey: gradeKeys.all });
    },
  });
}

/** Bỏ cache của bài đã xoá (chi tiết, thống kê, roster, bộ test): gọi khi trang chi tiết đã gỡ. */
export function removeDeletedAssignmentQueries(qc: ReturnType<typeof useQueryClient>, assignmentId: string) {
  qc.removeQueries({ queryKey: assignmentManageKeys.stats(assignmentId) });
  qc.removeQueries({ queryKey: [...assignmentManageKeys.all, "roster", assignmentId] });
  qc.removeQueries({ queryKey: assignmentKeys.detail(assignmentId) });
  qc.removeQueries({ queryKey: assignmentKeys.testCases(assignmentId) });
}
