"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import { orgScheduleKeys } from "@/hooks/queries/use-org-schedule";
import { orgLeaveRequestService, type OrgLeaveListParams } from "@/services/org-leave-request.service";

export const orgLeaveKeys = {
  all: ["org-leave-requests"] as const,
  list: (orgId: string, params: OrgLeaveListParams) => [...orgLeaveKeys.all, orgId, params] as const,
};

export function useOrgLeaveRequests(orgId: string, params: OrgLeaveListParams) {
  return useQuery({
    queryKey: orgLeaveKeys.list(orgId, params),
    queryFn: () => orgLeaveRequestService.list(orgId, params),
    enabled: !!orgId,
    placeholderData: keepPreviousData,
  });
}

/**
 * Duyệt / từ chối một đơn. Duyệt ghi người dạy thay vào buổi nên lịch tổng cũng phải tải lại; lỗi hiện thông điệp backend
 * (đã tiếng Việt: người dạy thay bận, buổi đã kết thúc, đơn đã được xử lý...).
 */
export function useDecideOrgLeaveRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { requestId: string; decision: "approve" | "reject"; note: string; substituteTeacherId?: string }) =>
      v.decision === "approve"
        ? orgLeaveRequestService.approve(v.requestId, {
            ...(v.substituteTeacherId ? { substitute_teacher_id: v.substituteTeacherId } : {}),
            ...(v.note.trim() ? { note: v.note.trim() } : {}),
          })
        : orgLeaveRequestService.reject(v.requestId, v.note.trim()),
    onSuccess: (_data, v) => toast.success(v.decision === "approve" ? "Đã duyệt đơn xin nghỉ." : "Đã từ chối đơn xin nghỉ."),
    onError: (error) => toast.error(getErrorMessage(error, "Chưa xử lý được đơn, vui lòng thử lại.")),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: orgLeaveKeys.all });
      void qc.invalidateQueries({ queryKey: orgScheduleKeys.all });
    },
  });
}
