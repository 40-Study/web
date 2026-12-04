/**
 * React Query cho "Quản lý bài tập của giảng viên" (việc cần làm, danh sách có lọc, chi tiết bài, thao tác hàng loạt).
 * Hook ghi KHÔNG tự hiện toast: kết quả mỗi thao tác khác nhau (bỏ qua ai, vì sao, cooldown tới khi nào) nên màn hình tự
 * nói qua toast + vùng aria-live. Sau mọi thao tác ghi, làm mới cả nhóm khoá `assignment-manage` (việc cần làm, badge,
 * danh sách, chi tiết) vì một thao tác đổi số liệu ở nhiều nơi.
 */

import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import {
  assignmentManageService,
  type DuplicateAssignmentInput,
  type ExtensionStatus,
  type FinalizeMode,
  type ManageScope,
  type RosterStateFilter,
  type TeacherAssignmentListParams,
} from "@/services/assignment-manage.service";
import { gradeService } from "@/services/grade.service";
import { gradeTitleFor, GRADE_MAX_SCORE } from "@/lib/submission-grading";
import { assignmentKeys } from "./use-assignments";
import { gradeKeys } from "./use-grades";
import { submissionKeys } from "./use-submissions";
import { useAuthStore } from "@/stores/auth.store";
import { mapOrgRoleToSystemRole } from "@/lib/role-resolution";
import { normalizeRole } from "@/lib/routes";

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
 * Có được bật "Toàn tổ chức" (`scope=org`) không. Backend chỉ cho chủ (`ORG_OWNER` active) của tổ chức ĐANG CHỌN trong token
 * và tự kiểm lại trong DB, nên đây chỉ là điều kiện hiện nút: vai đang dùng là ORG_OWNER, hoặc vai đang dùng thuộc một tổ
 * chức mà người dùng cũng là chủ (giảng viên kiêm chủ trung tâm). Sai thì backend trả 403 và trang quay về "Của tôi".
 */
export function useCanUseOrgScope(): boolean {
  const { activeRole, activeUnifiedRole, roles } = useAuthStore();
  if (normalizeRole(activeRole) === "ORG_OWNER") return true;
  const orgId = activeUnifiedRole?.organization_id;
  if (!orgId) return false;
  return (roles ?? []).some((r) => r.organization_id === orgId && normalizeRole(r.role_name) === "ORG_OWNER");
}

export function useTeacherTodo(scope: ManageScope) {
  return useQuery({
    queryKey: assignmentManageKeys.todo(scope),
    queryFn: () => assignmentManageService.getTodo({ scope }),
  });
}

export function useTeacherTodoCount(enabled: boolean, scope: ManageScope = "me") {
  return useQuery({
    queryKey: assignmentManageKeys.todoCount(scope),
    queryFn: () => assignmentManageService.getTodoCount(scope),
    enabled,
    refetchInterval: enabled ? TODO_COUNT_REFETCH_MS : false,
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

/**
 * Chấm nhanh (A4): lưu điểm + nhận xét rồi chốt (`is_final=true`) trong sổ điểm lớp. Chưa có điểm thì tạo điểm gắn bài
 * (cùng tên "Bài tập: <tên>" và loại như chốt hàng loạt) rồi chốt; đã có điểm (nhập tay, 0 tự động) thì sửa và chốt.
 * Gọi thẳng service để chỉ có MỘT toast do màn hình hiện (hook sổ điểm cũ tự toast ở mỗi bước).
 */
export function useSaveFinalGrade() {
  const invalidate = useInvalidateManage();
  const invalidateGrades = useInvalidateGrades();
  return useMutation({
    mutationFn: async (v: {
      assignmentId: string;
      assignmentTitle: string;
      assignmentType: string;
      classId: string;
      studentId: string;
      gradeId?: string;
      score: number;
      maxScore?: number;
      feedback: string;
    }) => {
      if (v.gradeId) {
        return gradeService.updateGrade(v.gradeId, { score: v.score, feedback: v.feedback, is_final: true });
      }
      const created = await gradeService.createGrade(v.classId, {
        student_id: v.studentId,
        grade_type: v.assignmentType === "project" ? "project" : "assignment",
        title: gradeTitleFor(v.assignmentTitle),
        score: v.score,
        max_score: v.maxScore ?? GRADE_MAX_SCORE,
        assignment_id: v.assignmentId,
        ...(v.feedback ? { feedback: v.feedback } : {}),
      });
      return gradeService.updateGrade(created.id, { is_final: true });
    },
    onSettled: (_d, _e, v) => {
      invalidate(v.assignmentId);
      invalidateGrades();
    },
  });
}
