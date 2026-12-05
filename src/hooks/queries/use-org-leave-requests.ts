/**
 * Đơn xin nghỉ của giảng viên trong khu tổ chức (/org/leave-requests, GD2 W2b). Khoá query theo tổ chức đang chọn để đổi tổ
 * chức không hiện nhầm đơn của tổ chức cũ.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  orgLeaveReviewService,
  type ApproveLeaveInput,
  type OrgLeaveFilter,
} from "@/services/org-leave-review.service";
import { orgAuditLogKeys } from "./use-audit-logs";
import { classScheduleKeys } from "./use-class-schedule";
import { classKeys } from "./use-classes";
import { sessionKeys } from "./use-sessions";

export const orgLeaveKeys = {
  all: ["org-leave-requests"] as const,
  list: (orgId: string, filter: OrgLeaveFilter) => [...orgLeaveKeys.all, "list", orgId, filter] as const,
  candidates: (requestId: string, keyword: string) => [...orgLeaveKeys.all, "candidates", requestId, keyword] as const,
};

export function useOrgLeaveRequests(orgId: string, filter: OrgLeaveFilter, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: orgLeaveKeys.list(orgId, filter),
    queryFn: () => orgLeaveReviewService.list(orgId, filter),
    enabled: !!orgId && (options.enabled ?? true),
    placeholderData: keepPreviousData,
  });
}

export function useLeaveSubstituteCandidates(requestId: string, keyword: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: orgLeaveKeys.candidates(requestId, keyword),
    queryFn: () => orgLeaveReviewService.substituteCandidates(requestId, keyword),
    enabled: !!requestId && (options.enabled ?? true),
    placeholderData: keepPreviousData,
  });
}

/**
 * Sau duyệt / từ chối (kể cả lỗi: đơn có thể đã đổi ở nơi khác): làm mới danh sách đơn, nhật ký tổ chức (dòng leave.*), và
 * lớp / buổi / lịch (duyệt gán người dạy thay cho buổi).
 */
function useInvalidateAfterDecision() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [orgLeaveKeys.all, orgAuditLogKeys.all, classKeys.all, sessionKeys.all, classScheduleKeys.all].map((queryKey) =>
        qc.invalidateQueries({ queryKey })
      )
    );
}

/** Lỗi để nơi gọi hiện tại chỗ (dialog). */
export function useApproveLeave() {
  const invalidate = useInvalidateAfterDecision();
  return useMutation({
    mutationFn: ({ requestId, input }: { requestId: string; input: ApproveLeaveInput }) =>
      orgLeaveReviewService.approve(requestId, input),
    onSettled: invalidate,
  });
}

export function useRejectLeave() {
  const invalidate = useInvalidateAfterDecision();
  return useMutation({
    mutationFn: ({ requestId, note }: { requestId: string; note: string }) => orgLeaveReviewService.reject(requestId, note),
    onSettled: invalidate,
  });
}
