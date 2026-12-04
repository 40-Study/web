/**
 * React Query cho xin phép vắng (services/absence-request.service.ts): phía phụ huynh theo từng con, phía giảng viên
 * theo lớp. Duyệt đơn ghi điểm danh `excused` ở backend nên phải làm mới điểm danh của buổi đó.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  absenceErrorMessage,
  absenceRequestService,
  isAbsenceErrorCode,
  type AbsenceListParams,
  type CreateAbsenceBody,
} from "@/services/absence-request.service";
import { sessionKeys } from "@/hooks/queries/use-sessions";
import { parentDashboardKeys } from "@/hooks/queries/use-parent-dashboard";

export const absenceKeys = {
  all: ["absence-requests"] as const,
  child: (childId: string) => [...absenceKeys.all, "child", childId] as const,
  childList: (childId: string, params: AbsenceListParams) => [...absenceKeys.child(childId), params] as const,
  teacher: () => [...absenceKeys.all, "teacher"] as const,
  teacherList: (params: AbsenceListParams) => [...absenceKeys.teacher(), params] as const,
  mine: () => [...absenceKeys.all, "mine"] as const,
  mineList: (params: AbsenceListParams) => [...absenceKeys.mine(), params] as const,
};

export function useChildAbsenceRequests(childId: string, params: AbsenceListParams) {
  return useQuery({
    queryKey: absenceKeys.childList(childId, params),
    queryFn: () => absenceRequestService.listForChild(childId, params),
    enabled: !!childId,
    placeholderData: keepPreviousData,
  });
}

export function useCreateAbsenceRequest(childId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAbsenceBody) => absenceRequestService.create(childId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: absenceKeys.child(childId) });
      toast.success("Đã gửi đơn xin phép vắng. Giảng viên lớp sẽ xem và phản hồi.");
    },
    // Lỗi hiện ngay dưới form (nơi gọi đọc `error`), không toast trùng.
  });
}

/** Học sinh tự xin phép: danh sách đơn của chính mình (cả đơn phụ huynh gửi cho mình). */
export function useMyAbsenceRequests(params: AbsenceListParams) {
  return useQuery({
    queryKey: absenceKeys.mineList(params),
    queryFn: () => absenceRequestService.listForStudent(params),
    placeholderData: keepPreviousData,
  });
}

export function useCreateMyAbsenceRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAbsenceBody) => absenceRequestService.createForStudent(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: absenceKeys.mine() });
      toast.success("Đã gửi đơn xin nghỉ. Giảng viên lớp sẽ xem và phản hồi.");
    },
  });
}

export function useCancelMyAbsenceRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => absenceRequestService.cancelForStudent(requestId),
    onSuccess: () => toast.success("Đã huỷ đơn xin nghỉ."),
    onError: (error) => toast.error(absenceErrorMessage(error, "Chưa huỷ được đơn, vui lòng thử lại.")),
    onSettled: () => qc.invalidateQueries({ queryKey: absenceKeys.mine() }),
  });
}

export function useCancelAbsenceRequest(childId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => absenceRequestService.cancel(childId, requestId),
    onSuccess: () => toast.success("Đã huỷ đơn xin phép."),
    onError: (error) => toast.error(absenceErrorMessage(error, "Chưa huỷ được đơn, vui lòng thử lại.")),
    // Thành công hay lỗi (vd. NOT_PENDING: giảng viên vừa duyệt) đều làm mới để thấy trạng thái thật.
    onSettled: () => qc.invalidateQueries({ queryKey: absenceKeys.child(childId) }),
  });
}

export function useTeacherAbsenceRequests(params: AbsenceListParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: absenceKeys.teacherList(params),
    queryFn: () => absenceRequestService.listForTeacher(params),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
  });
}

export function useReviewAbsenceRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, decision, note }: { requestId: string; decision: "approve" | "reject"; note?: string; sessionId: string }) =>
      absenceRequestService.review(requestId, decision, note),
    onSuccess: (data, { decision, sessionId }) => {
      toast.success(
        decision === "reject"
          ? "Đã từ chối đơn."
          : data.attendance_updated === false
            ? "Đã cho phép vắng. Điểm danh giữ nguyên vì học sinh đã có điểm danh có mặt/đi muộn."
            : "Đã cho phép vắng. Điểm danh buổi này đã ghi \"Có phép\"."
      );
      // Duyệt: backend đổi/tạo dòng điểm danh `excused` của con trong buổi đó. Làm mới bảng điểm danh của buổi (trang
      // điểm danh lớp) và điểm danh phía phụ huynh nếu cùng phiên trình duyệt có cache.
      if (decision === "approve") {
        void qc.invalidateQueries({ queryKey: sessionKeys.attendances(data.session_id || sessionId) });
        void qc.invalidateQueries({ queryKey: parentDashboardKeys.attendance(data.student_id) });
      }
    },
    onError: (error) => {
      if (isAbsenceErrorCode(error, "ERR_SESSION_CANCELLED")) {
        toast.error("Buổi học đã bị huỷ sau khi đơn được gửi nên không duyệt được, chỉ có thể từ chối.");
        return;
      }
      toast.error(absenceErrorMessage(error, "Chưa xử lý được đơn, vui lòng thử lại."));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: absenceKeys.teacher() }),
  });
}
