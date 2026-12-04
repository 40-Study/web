/**
 * Hooks cho khu quản lý tổ chức (/org/**). Tổ chức lấy từ vai trò đang dùng (activeOrg trong auth store): chủ tổ chức
 * chỉ làm việc trong tổ chức đó, đúng với kiểm RequireOrgPermission ở backend (active_org_id phải khớp).
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { classKeys } from "@/hooks/queries/use-classes";
import { platformFeeKeys } from "@/hooks/queries/use-platform-fee";
import { ApiError } from "@/lib/errors";
import { classService, type CreateClassDTO } from "@/services/class.service";
import { organizationService } from "@/services/organization.service";
import { useAuthStore } from "@/stores/auth.store";

export const orgAreaKeys = {
  all: ["org-area"] as const,
  detail: (orgId: string) => [...orgAreaKeys.all, "detail", orgId] as const,
  members: (orgId: string) => [...orgAreaKeys.all, "members", orgId] as const,
  /** Mọi trang/bộ lọc danh sách lớp của một tổ chức (để làm mới sau khi tạo lớp). */
  classesOf: (orgId: string) => [...orgAreaKeys.all, "classes", orgId] as const,
  classes: (orgId: string, filter: { keyword: string; status: string; page: number }) =>
    [...orgAreaKeys.all, "classes", orgId, filter] as const,
};

/** id tổ chức của vai trò đang dùng; rỗng khi vai trò không gắn tổ chức. */
export function useActiveOrgId(): string {
  return useAuthStore((s) => s.activeOrg?.id) ?? "";
}

export function useOrgDetail(orgId: string) {
  return useQuery({
    queryKey: orgAreaKeys.detail(orgId),
    queryFn: () => organizationService.getById(orgId),
    enabled: !!orgId,
  });
}

/** `enabled: false` để nơi không có quyền xem thành viên (vd tổng quan của kế toán) không gọi API sẽ trả 403. */
export function useOrgMembers(orgId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: orgAreaKeys.members(orgId),
    queryFn: () => organizationService.getMembers(orgId),
    enabled: !!orgId && (options.enabled ?? true),
  });
}

export function useOrgClasses(
  orgId: string,
  filter: { keyword: string; status: string; page: number },
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: orgAreaKeys.classes(orgId, filter),
    queryFn: () =>
      organizationService.getClasses(orgId, {
        keyword: filter.keyword || undefined,
        status: filter.status || undefined,
        page: filter.page,
        page_size: 20,
      }),
    enabled: !!orgId && (options.enabled ?? true),
    placeholderData: (prev) => prev,
  });
}

/**
 * Tạo lớp trong tổ chức (POST /classes kèm `organization_id`, GD1 W1c). Backend cho phép khi có ORG_CLASSES_MANAGE hoặc
 * vai ORG_TEACHER trong tổ chức; người tạo thành giảng viên chính, lớp bắt đầu ở trạng thái nháp. Tạo xong làm mới danh
 * sách lớp của tổ chức (mọi bộ lọc) và "lớp của tôi".
 */
export function useCreateOrgClass(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Omit<CreateClassDTO, "organization_id">) =>
      classService.createStandalone({ ...input, organization_id: orgId }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: orgAreaKeys.classesOf(orgId) });
      void qc.invalidateQueries({ queryKey: classKeys.mine() });
    },
    onError: (error) => {
      // businessRequest không đi qua interceptor nên không có sự kiện phí sàn: tự làm mới /platform-fee/me để banner và
      // trạng thái khoá của nút theo kịp (không phát lại sự kiện, tránh toast trùng với câu lỗi trong hộp).
      if (error instanceof ApiError && error.code === "PLATFORM_FEE_EXPIRED")
        void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "my"] });
    },
  });
}
