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

/** Duyệt / từ chối: làm mới mọi danh sách đơn (đơn rời tab "Chờ duyệt"). Lỗi để nơi gọi hiện tại chỗ (dialog). */
export function useApproveLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, input }: { requestId: string; input: ApproveLeaveInput }) =>
      orgLeaveReviewService.approve(requestId, input),
    onSettled: () => qc.invalidateQueries({ queryKey: orgLeaveKeys.all }),
  });
}

export function useRejectLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, note }: { requestId: string; note: string }) => orgLeaveReviewService.reject(requestId, note),
    onSettled: () => qc.invalidateQueries({ queryKey: orgLeaveKeys.all }),
  });
}
