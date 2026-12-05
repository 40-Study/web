/**
 * Chi nhánh, phòng học, lịch tổng của tổ chức (GD1 W1d). Khoá query theo tổ chức để đổi tổ chức không hiện nhầm dữ liệu cũ.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/errors";
import {
  orgBranchService,
  type CreateOrgBranchInput,
  type CreateOrgRoomInput,
  type OrgRoomFilter,
  type OrgScheduleQuery,
  type UpdateOrgBranchInput,
  type UpdateOrgRoomInput,
} from "@/services/org-branch.service";
import { platformFeeKeys } from "./use-platform-fee";

export const orgBranchKeys = {
  all: ["org-branches"] as const,
  branches: (orgId: string) => [...orgBranchKeys.all, "branches", orgId] as const,
  rooms: (orgId: string, filter: OrgRoomFilter = {}) => [...orgBranchKeys.all, "rooms", orgId, filter] as const,
  schedule: (orgId: string, query: OrgScheduleQuery) => [...orgBranchKeys.all, "schedule", orgId, query] as const,
};

export function useOrgBranches(orgId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: orgBranchKeys.branches(orgId),
    queryFn: () => orgBranchService.listBranches(orgId),
    enabled: !!orgId && (options.enabled ?? true),
  });
}

export function useOrgRooms(orgId: string, filter: OrgRoomFilter = {}, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: orgBranchKeys.rooms(orgId, filter),
    queryFn: () => orgBranchService.listRooms(orgId, filter),
    enabled: !!orgId && (options.enabled ?? true),
    // 403 (không có quyền xem phòng / không đúng tổ chức đang chọn) không thử lại.
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
  });
}

export function useOrgSchedule(orgId: string, query: OrgScheduleQuery, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: orgBranchKeys.schedule(orgId, query),
    queryFn: () => orgBranchService.getSchedule(orgId, query),
    enabled: !!orgId && (options.enabled ?? true),
    placeholderData: keepPreviousData,
  });
}

/**
 * Sau mọi lần ghi (kể cả lỗi: bản ghi có thể đã đổi ở nơi khác) làm mới chi nhánh, phòng và lịch tổng. 403
 * PLATFORM_FEE_EXPIRED (businessRequest không qua interceptor nên không có sự kiện phí sàn): làm mới /platform-fee/me.
 */
function usePlaceMutation<TVars>(mutationFn: (vars: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: (_data, error) => {
      void qc.invalidateQueries({ queryKey: orgBranchKeys.all });
      if (error instanceof ApiError && error.code === "PLATFORM_FEE_EXPIRED")
        void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "my"] });
    },
  });
}

export function useCreateOrgBranch(orgId: string) {
  return usePlaceMutation((input: CreateOrgBranchInput) => orgBranchService.createBranch(orgId, input));
}

export function useUpdateOrgBranch(orgId: string) {
  return usePlaceMutation(({ id, input }: { id: string; input: UpdateOrgBranchInput }) =>
    orgBranchService.updateBranch(orgId, id, input)
  );
}

export function useDeleteOrgBranch(orgId: string) {
  return usePlaceMutation((id: string) => orgBranchService.deleteBranch(orgId, id));
}

export function useCreateOrgRoom(orgId: string) {
  return usePlaceMutation((input: CreateOrgRoomInput) => orgBranchService.createRoom(orgId, input));
}

export function useUpdateOrgRoom(orgId: string) {
  return usePlaceMutation(({ id, input }: { id: string; input: UpdateOrgRoomInput }) => orgBranchService.updateRoom(orgId, id, input));
}

export function useDeleteOrgRoom(orgId: string) {
  return usePlaceMutation((id: string) => orgBranchService.deleteRoom(orgId, id));
}
