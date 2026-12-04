import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import { isOrgWorkingRole } from "@/lib/org-permissions";
import { normalizeRole } from "@/lib/routes";
import { useOrgPermissions } from "@/hooks/queries/use-org-permissions";
import { useAuthStore } from "@/stores/auth.store";
import {
  platformFeeService,
  type PlatformFeeAssignInput,
  type PlatformFeeInvoice,
  type PlatformFeePeriod,
  type PlatformFeeTarget,
  type PlatformFeeTierInput,
  type PlatformInvoiceStatus,
  type SubscriptionState,
} from "@/services/platform-fee.service";

export const platformFeeKeys = {
  all: ["platform-fee"] as const,
  my: (scope: string) => [...platformFeeKeys.all, "my", scope] as const,
  myInvoices: (scope: string, page: number) => [...platformFeeKeys.all, "my-invoices", scope, page] as const,
  verify: (id: string) => [...platformFeeKeys.all, "verify", id] as const,
  adminTiers: () => [...platformFeeKeys.all, "admin", "tiers"] as const,
  adminSubs: (params: Record<string, unknown>) => [...platformFeeKeys.all, "admin", "subs", params] as const,
  adminInvoices: (params: Record<string, unknown>) => [...platformFeeKeys.all, "admin", "invoices", params] as const,
  adminOwners: (type: PlatformFeeTarget, q: string) => [...platformFeeKeys.all, "admin", "owners", type, q] as const,
  adminReviews: (params: Record<string, unknown>) => [...platformFeeKeys.all, "admin", "reviews", params] as const,
};

/**
 * Vai đang dùng có chịu phí sàn không: TEACHER, hoặc một vai làm việc của tổ chức (chủ, quản trị, giáo vụ, kế toán) đang
 * chọn tổ chức. Backend khoá cả 4 vai tổ chức khi trung tâm hết hạn nên cả 4 đều thấy banner.
 * `canPay`: được tạo hoá đơn / thanh toán. Giảng viên và chủ tổ chức luôn được (đường cũ, backend ResolvePlatformFeeOwner);
 * vai tổ chức khác chỉ khi giữ ORG_PLATFORM_FEE_MANAGE (backend B0e mở cho quyền này).
 * `scope` gắn vào query key để đổi vai / đổi tổ chức không dùng nhầm dữ liệu của chủ cũ.
 */
export function usePlatformFeeScope(): { partner: boolean; scope: string; canPay: boolean } {
  const activeRole = useAuthStore((s) => s.activeRole);
  const activeOrg = useAuthStore((s) => s.activeOrg);
  const userId = useAuthStore((s) => s.user?.id);
  const role = normalizeRole(activeRole);
  const orgStaff = isOrgWorkingRole(role) && role !== "ORG_OWNER" && !!activeOrg?.id;
  const { hasAny } = useOrgPermissions({ enabled: orgStaff });
  if (role === "TEACHER") return { partner: true, scope: `TEACHER:${userId ?? ""}`, canPay: true };
  if (role === "ORG_OWNER" && activeOrg?.id) return { partner: true, scope: `ORG:${activeOrg.id}`, canPay: true };
  if (orgStaff) return { partner: true, scope: `ORG:${activeOrg?.id}`, canPay: hasAny(["ORG_PLATFORM_FEE_MANAGE"]) };
  return { partner: false, scope: "none", canPay: false };
}

export function useMyPlatformFee() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { partner, scope } = usePlatformFeeScope();
  return useQuery({
    queryKey: platformFeeKeys.my(scope),
    queryFn: () => platformFeeService.getMy(),
    enabled: isAuthenticated && partner,
    staleTime: 60_000,
  });
}

export function useMyPlatformFeeInvoices(page = 1, enabled = true) {
  const { partner, scope } = usePlatformFeeScope();
  return useQuery({
    queryKey: platformFeeKeys.myInvoices(scope, page),
    queryFn: () => platformFeeService.listMyInvoices({ page, page_size: 10 }),
    enabled: partner && enabled,
  });
}

export function useCreatePlatformFeeInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (period: PlatformFeePeriod) => platformFeeService.createInvoice(period),
    onSuccess: () => void qc.invalidateQueries({ queryKey: platformFeeKeys.all }),
    onError: (error) => toast.error(getErrorMessage(error, "Không tạo được hoá đơn phí sàn")),
  });
}

const VERIFY_POLL_INTERVAL_MS = 5_000;
const VERIFY_POLL_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Poll POST /platform-fee/invoices/:id/verify mỗi 5 giây (chỉ sau khi đối tác bấm "Tôi đã chuyển khoản") tới khi
 * hoá đơn PAID, gặp lỗi thật (sai số tiền) hoặc hết 10 phút. PENDING không phải lỗi. Trả tiền xong làm mới mọi dữ
 * liệu phí sàn (hạn mới, mở khoá).
 */
export function usePlatformFeeInvoiceVerification(invoiceId: string, enabled: boolean) {
  const qc = useQueryClient();
  const startedAtRef = useRef<number | null>(null);
  if (enabled && startedAtRef.current === null) startedAtRef.current = Date.now();
  if (!enabled) startedAtRef.current = null;

  const query = useQuery({
    queryKey: platformFeeKeys.verify(invoiceId),
    queryFn: (): Promise<PlatformFeeInvoice> => platformFeeService.verifyMyInvoice(invoiceId),
    enabled: enabled && !!invoiceId,
    refetchInterval: (q) => {
      if (q.state.data?.status === "PAID" || q.state.data?.status === "CANCELLED" || q.state.data?.review_pending) return false;
      if (q.state.status === "error") return false;
      const startedAt = startedAtRef.current ?? Date.now();
      if (Date.now() - startedAt > VERIFY_POLL_TIMEOUT_MS) return false;
      return VERIFY_POLL_INTERVAL_MS;
    },
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const settled = useRef("");
  useEffect(() => {
    if (query.data?.status !== "PAID" || settled.current === invoiceId) return;
    settled.current = invoiceId;
    void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "my"] });
    void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "my-invoices"] });
  }, [query.data?.status, invoiceId, qc]);
  return query;
}

// ─── Admin ──────────────────────────────────────────────────────────────────

export function useAdminPlatformFeeTiers() {
  return useQuery({
    queryKey: platformFeeKeys.adminTiers(),
    queryFn: () => platformFeeService.adminListTiers(),
  });
}

function useAdminMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>, success: string, failure: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "admin"] });
      toast.success(success);
    },
    onError: (error) => toast.error(getErrorMessage(error, failure)),
  });
}

export function useSaveAdminPlatformFeeTier() {
  return useAdminMutation(
    ({ id, input }: { id?: string; input: PlatformFeeTierInput }) =>
      id ? platformFeeService.adminUpdateTier(id, input) : platformFeeService.adminCreateTier(input),
    "Đã lưu mức phí",
    "Không lưu được mức phí"
  );
}

export function useDeleteAdminPlatformFeeTier() {
  return useAdminMutation((id: string) => platformFeeService.adminDeleteTier(id), "Đã xoá mức phí", "Không xoá được mức phí");
}

export function useAdminPlatformFeeOwners(type: PlatformFeeTarget, q: string, enabled: boolean) {
  return useQuery({
    queryKey: platformFeeKeys.adminOwners(type, q),
    queryFn: () => platformFeeService.adminSearchOwners(type, q),
    enabled,
    staleTime: 30_000,
  });
}

export function useAdminPlatformSubscriptions(params: {
  owner_type: PlatformFeeTarget | "";
  state: SubscriptionState;
  page: number;
}) {
  return useQuery({
    queryKey: platformFeeKeys.adminSubs(params),
    queryFn: () => platformFeeService.adminListSubscriptions({ ...params, within_days: 30, page_size: 20 }),
  });
}

export function useAdminAssignPlatformFee() {
  return useAdminMutation(
    (input: PlatformFeeAssignInput) => platformFeeService.adminAssign(input),
    "Đã gán mức phí",
    "Không gán được mức phí"
  );
}

export function useAdminUnassignPlatformFee() {
  return useAdminMutation(
    (id: string) => platformFeeService.adminUnassign(id),
    "Đã bỏ áp phí sàn cho đối tác",
    "Không bỏ áp phí được"
  );
}

export function useAdminPlatformFeeInvoices(params: { status: PlatformInvoiceStatus | ""; page: number }) {
  return useQuery({
    queryKey: platformFeeKeys.adminInvoices(params),
    queryFn: () => platformFeeService.adminListInvoices({ ...params, page_size: 20 }),
  });
}

export function useAdminVerifyPlatformFeeInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => platformFeeService.adminVerifyInvoice(id),
    onSuccess: (inv) => {
      void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "admin"] });
      if (inv.status === "PAID") toast.success("Đã ghi nhận thanh toán, đối tác được gia hạn");
      else if (inv.review_pending) toast.info("Có khoản chuyển cần đối soát, xem tab Đối soát");
      else toast.info("Chưa thấy giao dịch khớp với hoá đơn này");
    },
    onError: (error) => toast.error(getErrorMessage(error, "Không kiểm tra được giao dịch")),
  });
}
