"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import { orgFacilityService, type OrgBranchInput, type OrgRoomInput } from "@/services/org-facility.service";

export const orgBranchKeys = {
  all: ["org-branches"] as const,
  list: (orgId: string) => [...orgBranchKeys.all, orgId] as const,
};

/** Cây chi nhánh -> phòng của tổ chức. `enabled` mặc định bật khi có orgId (ô chọn phòng chỉ tải khi hộp mở). */
export function useOrgBranches(orgId: string, enabled = true) {
  return useQuery({
    queryKey: orgBranchKeys.list(orgId),
    queryFn: () => orgFacilityService.listBranches(orgId),
    enabled: !!orgId && enabled,
    staleTime: 30_000,
  });
}

/** Mutation của trang chi nhánh: xong thì tải lại cây, lỗi hiện thông điệp backend (đã tiếng Việt: tên trùng, còn phòng...). */
function useBranchMutation<V>(orgId: string, fn: (vars: V) => Promise<unknown>, success: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: orgBranchKeys.list(orgId) });
      toast.success(success);
    },
    onError: (error) => toast.error(getErrorMessage(error, "Không lưu được thay đổi. Vui lòng thử lại.")),
  });
}

export function useCreateOrgBranch(orgId: string) {
  return useBranchMutation(orgId, (data: OrgBranchInput) => orgFacilityService.createBranch(orgId, data), "Đã thêm chi nhánh");
}

export function useUpdateOrgBranch(orgId: string) {
  return useBranchMutation(
    orgId,
    (v: { id: string; data: Partial<OrgBranchInput> }) => orgFacilityService.updateBranch(orgId, v.id, v.data),
    "Đã cập nhật chi nhánh",
  );
}

export function useDeleteOrgBranch(orgId: string) {
  return useBranchMutation(orgId, (id: string) => orgFacilityService.deleteBranch(orgId, id), "Đã xoá chi nhánh");
}

export function useCreateOrgRoom(orgId: string) {
  return useBranchMutation(
    orgId,
    (v: { branchId: string; data: OrgRoomInput }) => orgFacilityService.createRoom(orgId, v.branchId, v.data),
    "Đã thêm phòng học",
  );
}

export function useUpdateOrgRoom(orgId: string) {
  return useBranchMutation(
    orgId,
    (v: { id: string; data: Partial<OrgRoomInput> }) => orgFacilityService.updateRoom(orgId, v.id, v.data),
    "Đã cập nhật phòng học",
  );
}

export function useDeleteOrgRoom(orgId: string) {
  return useBranchMutation(orgId, (id: string) => orgFacilityService.deleteRoom(orgId, id), "Đã xoá phòng học");
}
