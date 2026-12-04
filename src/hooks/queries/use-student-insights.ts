/**
 * React Query cho "Quản lý học viên" của giảng viên (services/student-insight.service.ts): cảnh báo, danh sách kèm chỉ số,
 * hồ sơ theo tab, ngưỡng cảnh báo và chuỗi ngày học của học viên.
 */

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

const ALERT_PAGE_SIZE = 100;

/** Danh sách "cần chú ý" tải theo trang 100 (giới hạn page_size của backend), nút "Xem thêm" nạp trang kế. */
export function useStudentAlertPages(params: Omit<StudentAlertParams, "page" | "page_size">) {
  return useInfiniteQuery({
    queryKey: [...studentInsightKeys.alerts(), "pages", params] as const,
    queryFn: ({ pageParam }) => studentInsightService.listAlerts({ ...params, page: pageParam, page_size: ALERT_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? pages.length + 1 : undefined;
    },
    placeholderData: keepPreviousData,
  });
}

export function useStudentAlerts(params: StudentAlertParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: studentInsightKeys.alertList(params),
    queryFn: () => studentInsightService.listAlerts(params),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

export interface DismissOutcome {
  /** Tổng số cảnh báo đang mở của dòng lúc bấm. */
  total: number;
  /** Đã gỡ (gồm cảnh báo đã tự đóng giữa chừng: 409 STUDENT_ALERT_NOT_OPEN). */
  succeeded: number;
  failed: number;
  /** Lý do của lần thất bại đầu tiên (đã dịch). */
  reason?: string;
}

/** Gom kết quả gỡ từng cảnh báo: 409 STUDENT_ALERT_NOT_OPEN là "đã đóng" nên tính là đã gỡ. */
export function summarizeDismiss(results: PromiseSettledResult<unknown>[]): DismissOutcome {
  let succeeded = 0;
  let firstError: unknown;
  for (const r of results) {
    if (r.status === "fulfilled" || (r.reason as { code?: string } | undefined)?.code === "STUDENT_ALERT_NOT_OPEN") {
      succeeded++;
    } else if (firstError === undefined) {
      firstError = r.reason;
    }
  }
  const failed = results.length - succeeded;
  return {
    total: results.length,
    succeeded,
    failed,
    reason: failed > 0 ? insightErrorMessage(firstError, "Có lỗi xảy ra") : undefined,
  };
}

/**
 * "Gỡ cảnh báo" cho một học viên trong một lớp: tải lại MỌI cảnh báo đang mở của (học viên, lớp) — không chỉ những cảnh
 * báo đang hiện theo bộ lọc tín hiệu/mức — rồi gỡ từng cái. Báo đủ / một phần / thất bại.
 */
export function useDismissAlerts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ studentId, classId, note }: { studentId: string; classId: string; note?: string }) => {
      const open = await studentInsightService.listAlerts({
        student_id: studentId,
        class_id: classId,
        status: "open",
        page_size: 100,
      });
      const results = await Promise.allSettled(open.items.map((a) => studentInsightService.dismissAlert(a.id, note)));
      const outcome = summarizeDismiss(results);
      if (outcome.total > 0 && outcome.succeeded === 0) throw new DismissFailedError(outcome);
      return outcome;
    },
    onSuccess: (o) => {
      if (o.failed > 0) {
        toast.error(`Đã gỡ ${o.succeeded}/${o.total}, còn ${o.failed} chưa gỡ được: ${o.reason}`);
      } else {
        toast.success("Đã gỡ cảnh báo. Cảnh báo sẽ tự bật lại nếu có tín hiệu mới.");
      }
    },
    onError: (error) =>
      toast.error(
        error instanceof DismissFailedError
          ? `Chưa gỡ được cảnh báo nào: ${error.outcome.reason}`
          : insightErrorMessage(error, "Chưa gỡ được cảnh báo, vui lòng thử lại.")
      ),
    onSettled: () => qc.invalidateQueries({ queryKey: studentInsightKeys.all }),
  });
}

export class DismissFailedError extends Error {
  constructor(public outcome: DismissOutcome) {
    super(outcome.reason ?? "Chưa gỡ được cảnh báo");
    this.name = "DismissFailedError";
  }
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
