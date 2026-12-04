/**
 * Cài đặt tổ chức (GD0 W0d): hồ sơ tổ chức (§3b) và chuyển quyền sở hữu (§3c).
 */
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { bootstrapAuthSession } from "@/components/providers/auth-session";
import { refreshSession, suppressRoleChangedEvent } from "@/lib/api-client";
import { authService } from "@/services/auth.service";
import { organizationService, type UpdateOrgDTO } from "@/services/organization.service";
import {
  orgOwnershipTransferService,
  type RequestOwnershipTransferDTO,
} from "@/services/org-ownership-transfer.service";
import { isNoPendingTransfer } from "@/lib/org-ownership-transfer";
import { normalizeRole } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";
import { authKeys } from "./use-auth";
import { orgAreaKeys } from "./use-org-area";

export const orgSettingsKeys = {
  all: ["org-settings"] as const,
  access: (userId: string, roleId: string, orgId: string) =>
    [...orgSettingsKeys.all, "access", userId, roleId, orgId] as const,
  profile: (orgId: string) => [...orgSettingsKeys.all, "profile", orgId] as const,
  transfer: (userId: string, orgId: string) =>
    [...orgSettingsKeys.all, "transfer", userId, orgId] as const,
};

export const ORG_PROFILE_MANAGE = "ORG_PROFILE_MANAGE";

export type OrgSettingsAccess = "loading" | "error" | "allowed" | "denied";

/**
 * Cổng phần hồ sơ: có ORG_PROFILE_MANAGE trong tổ chức đang chọn không, đọc từ GET /auth/me/permissions. Phiên đang
 * kiểm, đang tải hay lỗi thì chưa mở (thất bại đóng). Khoá cache theo người dùng + vai + tổ chức. Backend vẫn tự kiểm.
 */
export function useOrgSettingsAccess(orgId: string) {
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const userId = useAuthStore((s) => s.user?.id) ?? "";
  const roleId = useAuthStore((s) => s.activeUnifiedRole?.id ?? s.activeRole) ?? "";
  const enabled = sessionStatus === "authenticated" && !!orgId;
  const query = useQuery({
    queryKey: orgSettingsKeys.access(userId, roleId, orgId),
    queryFn: () => authService.getMyPermissions(),
    enabled,
    staleTime: 60_000,
  });
  const access: OrgSettingsAccess =
    sessionStatus === "checking"
      ? "loading"
      : !enabled
        ? "denied"
        : query.data
          ? query.data.includes(ORG_PROFILE_MANAGE)
            ? "allowed"
            : "denied"
          : query.isError
            ? "error"
            : "loading";
  return { access, refetch: query.refetch };
}

/**
 * Vai đang dùng là đúng vai Chủ tổ chức (theo TÊN vai như backend kiểm ORG_OWNER_ONLY). Ưu tiên `role_name` gốc của
 * activeUnifiedRole: Quản trị tổ chức có đủ quyền tổ chức nhưng không được chuyển quyền sở hữu.
 */
export function useIsActiveOrgOwner(): boolean {
  const roleName = useAuthStore((s) => s.activeUnifiedRole?.role_name ?? s.activeRole);
  return normalizeRole(roleName) === "ORG_OWNER";
}

export function useOrgProfile(orgId: string, enabled: boolean) {
  return useQuery({
    queryKey: orgSettingsKeys.profile(orgId),
    queryFn: () => organizationService.getProfile(orgId),
    enabled: enabled && !!orgId,
  });
}

export function useUpdateOrgProfile(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateOrgDTO) => organizationService.updateProfile(orgId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: orgSettingsKeys.profile(orgId) });
      qc.invalidateQueries({ queryKey: orgAreaKeys.detail(orgId) });
    },
    // Form tự hiện lỗi tại chỗ: tắt toast mặc định của app (mutations.onError) để không báo hai lần.
    onError: () => {},
  });
}

/**
 * Yêu cầu chuyển quyền đang chờ của tổ chức. 404 TRANSFER_NOT_FOUND = không có yêu cầu: trả `null` (không phải lỗi).
 */
export async function fetchOwnershipTransferOrNull(orgId: string) {
  try {
    return await orgOwnershipTransferService.get(orgId);
  } catch (error) {
    if (isNoPendingTransfer(error)) return null;
    throw error;
  }
}

export function useOwnershipTransfer(orgId: string, enabled = true) {
  const userId = useAuthStore((s) => s.user?.id) ?? "";
  return useQuery({
    queryKey: orgSettingsKeys.transfer(userId, orgId),
    queryFn: () => fetchOwnershipTransferOrNull(orgId),
    enabled: enabled && !!orgId,
  });
}

/**
 * Yêu cầu đang chờ mà người dùng là NGƯỜI NHẬN, dò trên mọi tổ chức họ có vai (email chưa kèm đường dẫn có id tổ chức).
 * Tổ chức lỗi khi dò thì bỏ qua (không chặn các tổ chức khác).
 */
export function useIncomingOwnershipTransfers(orgIds: string[]) {
  const userId = useAuthStore((s) => s.user?.id) ?? "";
  const results = useQueries({
    queries: orgIds.map((orgId) => ({
      queryKey: orgSettingsKeys.transfer(userId, orgId),
      queryFn: () => fetchOwnershipTransferOrNull(orgId),
      enabled: !!userId,
    })),
  });
  return {
    isLoading: results.some((r) => r.isLoading),
    transfers: results.flatMap((r) => (r.data && r.data.to.id === userId ? [r.data] : [])),
  };
}

function useInvalidateTransfer(orgId: string) {
  const qc = useQueryClient();
  return () =>
    qc.invalidateQueries({
      queryKey: [...orgSettingsKeys.all, "transfer"],
      predicate: (q) => q.queryKey[3] === orgId,
    });
}

export function useRequestOwnershipTransfer(orgId: string) {
  const invalidate = useInvalidateTransfer(orgId);
  return useMutation({
    mutationFn: (data: RequestOwnershipTransferDTO) =>
      orgOwnershipTransferService.request(orgId, data),
    // Biến của mutation chứa mật khẩu: không giữ trong MutationCache sau khi xong (nơi gọi còn reset()).
    gcTime: 0,
    // Hộp xác nhận tự hiện lỗi: tắt toast mặc định để không báo hai lần.
    onError: () => {},
    onSettled: invalidate,
  });
}

/** Chủ tổ chức huỷ, hoặc người nhận từ chối (cùng DELETE). */
export function useCancelOwnershipTransfer(orgId: string) {
  const invalidate = useInvalidateTransfer(orgId);
  return useMutation({
    mutationFn: () => orgOwnershipTransferService.cancel(orgId),
    onError: () => {},
    onSettled: invalidate,
  });
}

/** Kết quả xác nhận: đã vào vai Chủ tổ chức (`switched`) hay đã nhận quyền nhưng phải tự chọn vai/đăng nhập lại. */
export type AcceptOwnershipOutcome = "switched" | "needs-role-selection" | "needs-login";

/**
 * Sau khi nhận quyền: access token cũ bị 401 ROLE_CHANGED. Làm mới phiên (refresh vẫn được chấp nhận), tìm vai Chủ
 * tổ chức vừa có ở đúng tổ chức và chuyển sang vai đó (token mới mang active_org_id mà mọi API /org cần).
 */
async function enterOrgAsOwner(orgId: string, qc: QueryClient): Promise<AcceptOwnershipOutcome> {
  try {
    await refreshSession();
  } catch {
    return "needs-login";
  }
  try {
    const { roles } = await authService.getMyRoles();
    const owner = roles.find(
      (r) => normalizeRole(r.role_name) === "ORG_OWNER" && r.organization_id === orgId
    );
    if (!owner) {
      await bootstrapAuthSession(true);
      return "needs-role-selection";
    }
    const res = await authService.switchRole({
      role_id: owner.id,
      role_type: owner.type,
      organization_id: owner.organization_id,
    });
    // Như useSwitchRole: chỉ coi là đã đổi vai khi server cấp token mới.
    if (!res.data?.access_token || !res.data.active_role) {
      await bootstrapAuthSession(true);
      return "needs-role-selection";
    }
    const store = useAuthStore.getState();
    store.setActiveRole(normalizeRole(res.data.active_role.role_name));
    store.setActiveUnifiedRole(res.data.active_role);
    await bootstrapAuthSession(true);
    return "switched";
  } catch {
    return "needs-role-selection";
  } finally {
    qc.invalidateQueries({ queryKey: authKeys.all });
    qc.invalidateQueries({
      queryKey: [...orgSettingsKeys.all, "transfer"],
      predicate: (q) => q.queryKey[3] === orgId,
    });
  }
}

/**
 * Người nhận xác nhận bằng OTP. Trong suốt quá trình (gửi mã → làm mới phiên → đổi vai) tạm chặn sự kiện đổi vai chung
 * để handler toàn cục không tải lại trang về trang chủ vai cũ chen ngang. Lỗi của bước xác nhận được ném ra; các bước
 * sau khi đã nhận quyền không ném, chỉ báo kết quả.
 */
export function useAcceptOwnershipTransfer(orgId: string) {
  const qc = useQueryClient();
  const invalidate = useInvalidateTransfer(orgId);
  return useMutation({
    mutationFn: async (otp: string): Promise<AcceptOwnershipOutcome> => {
      const release = suppressRoleChangedEvent();
      let outcome: AcceptOwnershipOutcome | null = null;
      try {
        await orgOwnershipTransferService.accept(orgId, otp);
        outcome = await enterOrgAsOwner(orgId, qc);
        return outcome;
      } finally {
        // Đã nạp lại phiên (switched / needs-role-selection): bỏ sự kiện đã nuốt. Còn lại (mã sai, refresh hỏng) thì
        // phát bù để handler chung xử lý nếu vai thật sự đã đổi.
        release({ handled: outcome === "switched" || outcome === "needs-role-selection" });
      }
    },
    // OTP nằm trong biến của mutation: không giữ trong MutationCache (nơi gọi còn reset()).
    gcTime: 0,
    // Trang tự hiện lỗi tại ô mã: tắt toast mặc định, chỉ tải lại yêu cầu.
    onError: () => {
      invalidate();
    },
  });
}
