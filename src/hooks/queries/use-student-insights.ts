/**
 * React Query cho "Quản lý học viên" của giảng viên (services/student-insight.service.ts): cảnh báo, danh sách kèm chỉ số,
 * hồ sơ theo tab, ngưỡng cảnh báo và chuỗi ngày học của học viên.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/auth.store";
import { normalizeRole } from "@/lib/routes";
import { insightErrorMessage } from "@/lib/student-insight";
import {
  studentInsightService,
  type AlertThresholdValues,
  type StudentAlertParams,
  type StudentInsightParams,
  type ThresholdTarget,
} from "@/services/student-insight.service";

export const studentInsightKeys = {
  all: ["student-insights"] as const,
  alerts: () => [...studentInsightKeys.all, "alerts"] as const,
  alertList: (params: StudentAlertParams) => [...studentInsightKeys.alerts(), params] as const,
  students: () => [...studentInsightKeys.all, "students"] as const,
  studentList: (params: StudentInsightParams) => [...studentInsightKeys.students(), params] as const,
  profile: (studentId: string) => [...studentInsightKeys.all, "profile", studentId] as const,
  profileTab: (studentId: string, tab: string, params?: object) =>
    [...studentInsightKeys.profile(studentId), tab, params ?? {}] as const,
  thresholds: () => [...studentInsightKeys.all, "thresholds"] as const,
  threshold: (target: ThresholdTarget) => [...studentInsightKeys.thresholds(), target] as const,
  streak: () => ["learning-streak", "me"] as const,
};

export function useStudentAlerts(params: StudentAlertParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: studentInsightKeys.alertList(params),
    queryFn: () => studentInsightService.listAlerts(params),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

/**
 * "Gỡ cảnh báo" cho một học viên trong lớp: bỏ qua MỌI cảnh báo đang mở của dòng đó (mỗi tín hiệu là một cảnh báo ở
 * backend). Cảnh báo đã đóng giữa chừng (409 STUDENT_ALERT_NOT_OPEN) coi như đã gỡ.
 */
export function useDismissAlerts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ alertIds, note }: { alertIds: string[]; note?: string }) => {
      const results = await Promise.allSettled(alertIds.map((id) => studentInsightService.dismissAlert(id, note)));
      const failed = results.filter(
        (r): r is PromiseRejectedResult =>
          r.status === "rejected" && !(r.reason && (r.reason as { code?: string }).code === "STUDENT_ALERT_NOT_OPEN")
      );
      if (failed.length > 0) throw failed[0].reason;
      return results.length;
    },
    onSuccess: () => toast.success("Đã gỡ cảnh báo. Cảnh báo sẽ tự bật lại nếu có tín hiệu mới."),
    onError: (error) => toast.error(insightErrorMessage(error, "Chưa gỡ được cảnh báo, vui lòng thử lại.")),
    onSettled: () => qc.invalidateQueries({ queryKey: studentInsightKeys.all }),
  });
}

/** Tính lại cảnh báo một lớp ngay (sau khi đổi ngưỡng). Lỗi để nơi gọi hiện (cần câu 429 trong vùng aria-live). */
export function useRecomputeAlerts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (classId: string) => studentInsightService.recompute(classId),
    onSuccess: () => qc.invalidateQueries({ queryKey: studentInsightKeys.all }),
  });
}

export function useStudentInsightList(params: StudentInsightParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: studentInsightKeys.studentList(params),
    queryFn: () => studentInsightService.listStudents(params),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

export function useStudentProfile(studentId: string) {
  return useQuery({
    queryKey: studentInsightKeys.profile(studentId),
    queryFn: () => studentInsightService.getProfile(studentId),
    enabled: !!studentId,
  });
}

export function useStudentAssignmentsTab(studentId: string, params: { page?: number; page_size?: number }) {
  return useQuery({
    queryKey: studentInsightKeys.profileTab(studentId, "assignments", params),
    queryFn: () => studentInsightService.getAssignments(studentId, params),
    enabled: !!studentId,
    placeholderData: keepPreviousData,
  });
}

export function useStudentAttendanceTab(studentId: string, params: { page?: number; page_size?: number }) {
  return useQuery({
    queryKey: studentInsightKeys.profileTab(studentId, "attendance", params),
    queryFn: () => studentInsightService.getAttendance(studentId, params),
    enabled: !!studentId,
    placeholderData: keepPreviousData,
  });
}

export function useStudentGradesTab(studentId: string) {
  return useQuery({
    queryKey: studentInsightKeys.profileTab(studentId, "grades"),
    queryFn: () => studentInsightService.getGrades(studentId),
    enabled: !!studentId,
  });
}

export function useStudentProgressTab(studentId: string) {
  return useQuery({
    queryKey: studentInsightKeys.profileTab(studentId, "progress"),
    queryFn: () => studentInsightService.getProgress(studentId),
    enabled: !!studentId,
  });
}

export function useStudentEvaluationsTab(studentId: string, params: { page?: number; page_size?: number }) {
  return useQuery({
    queryKey: studentInsightKeys.profileTab(studentId, "ai-evaluations", params),
    queryFn: () => studentInsightService.getEvaluations(studentId, params),
    enabled: !!studentId,
    placeholderData: keepPreviousData,
  });
}

export function useAlertThresholds(target: ThresholdTarget | null) {
  return useQuery({
    queryKey: target ? studentInsightKeys.threshold(target) : [...studentInsightKeys.thresholds(), "none"],
    queryFn: () => studentInsightService.getThresholds(target as ThresholdTarget),
    enabled: target !== null,
  });
}

/** Lưu ngưỡng của một cấp. Lỗi (gồm 400 INVALID_ALERT_THRESHOLD) để form tự hiện cạnh ô nhập. */
export function useSaveAlertThresholds() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ target, values }: { target: ThresholdTarget; values: AlertThresholdValues }) =>
      studentInsightService.putThresholds(target, values),
    onSuccess: (data, { target }) => {
      qc.setQueryData(studentInsightKeys.threshold(target), data);
      // Cấp dưới kế thừa cấp này: làm mới mọi cấp đã tải.
      void qc.invalidateQueries({ queryKey: studentInsightKeys.thresholds() });
    },
  });
}

export function useResetAlertThresholds() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (target: ThresholdTarget) =>
      target.scope === "teacher"
        ? studentInsightService.putThresholds(target, {
            absent_enabled: null,
            absent_consecutive: null,
            missed_enabled: null,
            missed_consecutive: null,
            score_drop_enabled: null,
            score_drop_percent: null,
            score_window: null,
            inactive_enabled: null,
            inactive_days: null,
            ai_needs_attention_enabled: null,
            no_parent_enabled: null,
          })
        : studentInsightService.deleteThresholds(target),
    onSuccess: (data, target) => {
      qc.setQueryData(studentInsightKeys.threshold(target), data);
      void qc.invalidateQueries({ queryKey: studentInsightKeys.thresholds() });
    },
  });
}

/** Chuỗi ngày học của học viên đang đăng nhập; chỉ gọi khi vai ĐANG DÙNG là học sinh (vai khác backend trả 403). */
export function useMyLearningStreak() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const activeRole = useAuthStore((s) => s.activeRole);
  const isStudent = normalizeRole(activeRole) === "STUDENT";
  return useQuery({
    queryKey: studentInsightKeys.streak(),
    queryFn: () => studentInsightService.getMyLearningStreak(),
    enabled: isAuthenticated && isStudent,
    staleTime: 5 * 60_000,
  });
}
