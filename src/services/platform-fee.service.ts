import { api } from "@/lib/api-client";

/**
 * Phí sàn theo kỳ (backend PR #204, API_DOCUMENTATION.md "Phí sàn theo kỳ"). Giảng viên (vai TEACHER) và chủ trung
 * tâm (vai ORG_OWNER đang chọn tổ chức) đóng phí theo tháng / quý / năm; admin quản lý mức phí và gán cho đối tác.
 */

export type PlatformFeeTarget = "TEACHER" | "ORG";
export type PlatformFeePeriod = "MONTHLY" | "QUARTERLY" | "YEARLY";
export type PlatformSubscriptionStatus = "ACTIVE" | "LOCKED";
export type PlatformInvoiceStatus = "PENDING" | "PAID" | "CANCELLED";

export const PLATFORM_FEE_PERIODS: readonly PlatformFeePeriod[] = ["MONTHLY", "QUARTERLY", "YEARLY"];

export const PLATFORM_FEE_PERIOD_LABELS: Record<PlatformFeePeriod, string> = {
  MONTHLY: "1 tháng",
  QUARTERLY: "3 tháng",
  YEARLY: "12 tháng",
};

export const PLATFORM_FEE_TARGET_LABELS: Record<PlatformFeeTarget, string> = {
  TEACHER: "Giảng viên",
  ORG: "Trung tâm",
};

/** Backend trả decimal dạng chuỗi ("500000") hoặc số; luôn đổi về number trước khi hiển thị. */
export type Money = number | string;

export function toMoney(value: Money | null | undefined): number {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export interface PlatformFeePeriodOption {
  period: PlatformFeePeriod;
  months: number;
  amount: Money;
  monthly_equivalent: Money;
  saving: Money;
}

export interface PlatformFeeTier {
  id: string;
  target: PlatformFeeTarget;
  name: string;
  scale: string;
  description?: string | null;
  monthly_price: Money;
  quarterly_price: Money;
  yearly_price: Money;
  is_active: boolean;
  options: PlatformFeePeriodOption[];
  subscription_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface PlatformSubscription {
  id: string;
  owner_type: PlatformFeeTarget;
  owner_id: string;
  owner_name?: string;
  tier?: PlatformFeeTier | null;
  period: PlatformFeePeriod;
  status: PlatformSubscriptionStatus;
  locked: boolean;
  paid_until: string;
  days_left: number;
  locked_at?: string | null;
  pending_invoices?: number;
  created_at?: string;
  updated_at?: string;
}

export interface PlatformFeeMy {
  owner_type: PlatformFeeTarget;
  owner_id: string;
  owner_name?: string;
  /** false = chưa được admin gán mức phí: không áp phí, không bị khoá. */
  enforced: boolean;
  subscription: PlatformSubscription | null;
}

export interface PlatformFeeInvoice {
  id: string;
  subscription_id: string;
  owner_type: PlatformFeeTarget;
  owner_id: string;
  /** Tên giảng viên / trung tâm; chỉ có ở danh sách hoá đơn của quản trị viên. */
  owner_name?: string;
  tier_id: string;
  tier_name: string;
  period: PlatformFeePeriod;
  months: number;
  amount: Money;
  currency: string;
  status: PlatformInvoiceStatus;
  payment_code: string;
  bank_transfer_info?: {
    bank_name: string;
    account_number: string;
    account_name: string;
    content: string;
  };
  created_at: string;
  paid_at?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  /** Chỉ có khi lần kiểm tra vừa ghi nhận tiền: hạn mới. */
  paid_until?: string | null;
  /** Sau mốc này hoá đơn chờ không trả được nữa (bị huỷ, lý do EXPIRED). */
  expires_at?: string;
  cancelled_at?: string | null;
  cancel_reason?: PlatformInvoiceCancelReason | null;
  /** Đã thấy khoản chuyển nhưng không tự ghi nhận được (hoá đơn đã huỷ / sai số tiền): chờ admin đối soát. */
  review_pending?: boolean;
}

export type PlatformInvoiceCancelReason = "SUPERSEDED" | "TIER_CHANGED" | "UNASSIGNED" | "EXPIRED";

export const PLATFORM_INVOICE_CANCEL_LABELS: Record<PlatformInvoiceCancelReason, string> = {
  SUPERSEDED: "Đã trả hoá đơn khác",
  TIER_CHANGED: "Mức phí đã đổi",
  UNASSIGNED: "Đã bỏ áp phí",
  EXPIRED: "Quá hạn thanh toán",
};

export type PaymentReviewReason = "INVOICE_CANCELLED" | "AMOUNT_MISMATCH" | "NO_SUBSCRIPTION" | "DUPLICATE";
export type PaymentReviewStatus = "OPEN" | "RESOLVED";
export type PaymentReviewAction = "EXTEND" | "REFUND";

export const PAYMENT_REVIEW_REASON_LABELS: Record<PaymentReviewReason, string> = {
  INVOICE_CANCELLED: "Hoá đơn đã huỷ / hết hạn",
  AMOUNT_MISMATCH: "Sai số tiền",
  NO_SUBSCRIPTION: "Không còn áp phí",
  DUPLICATE: "Chuyển trùng (hoá đơn đã trả)",
};

export interface PlatformFeePaymentReview {
  id: string;
  invoice_id: string;
  payment_code: string;
  invoice_status: PlatformInvoiceStatus;
  invoice_amount: Money;
  owner_type: PlatformFeeTarget;
  owner_id: string;
  owner_name: string;
  bank_transaction_id: string;
  amount: Money;
  transaction_at?: string | null;
  reason: PaymentReviewReason;
  status: PaymentReviewStatus;
  resolution?: PaymentReviewAction | null;
  note?: string | null;
  resolved_at?: string | null;
  created_at: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface PlatformFeeTierInput {
  target: PlatformFeeTarget;
  name: string;
  scale: string;
  description?: string;
  monthly_price: number;
  quarterly_price: number;
  yearly_price: number;
  is_active?: boolean;
}

export interface PlatformFeeAssignInput {
  owner_type: PlatformFeeTarget;
  owner_id: string;
  tier_id: string;
  period?: PlatformFeePeriod;
  /** RFC3339; chỉ gửi khi admin muốn đặt hạn cụ thể (mặc định: lúc gán + 30 ngày). */
  paid_until?: string;
  /** Cho phép hạn dưới 30 ngày (mặc định backend từ chối: luật báo trước 30 ngày). Được ghi nhật ký. */
  force_short_notice?: boolean;
}

export interface PlatformFeeOwnerCandidate {
  id: string;
  name: string;
  email?: string;
}

export type SubscriptionState = "" | "active" | "expiring" | "expired";

type R<T> = { data: T };

export const platformFeeService = {
  // ─── Đối tác ──────────────────────────────────────────────────────────────
  getMy: () => api.get<R<PlatformFeeMy>>("/platform-fee/me").then((r) => r.data.data),

  /** GET /platform-fee/tiers — các mức phí đang mở cho loại đối tác của mình (xem trước khi được gán). */
  getMyTiers: () => api.get<R<PlatformFeeTier[]>>("/platform-fee/tiers").then((r) => r.data.data ?? []),

  listMyInvoices: (params?: { status?: PlatformInvoiceStatus; page?: number; page_size?: number }) =>
    api
      .get<R<Paged<PlatformFeeInvoice>>>("/platform-fee/invoices", { params })
      .then((r) => r.data.data),

  createInvoice: (period: PlatformFeePeriod) =>
    api
      .post<R<PlatformFeeInvoice>>("/platform-fee/invoices", { period })
      .then((r) => r.data.data),

  verifyMyInvoice: (id: string) =>
    api
      .post<R<PlatformFeeInvoice>>(`/platform-fee/invoices/${id}/verify`)
      .then((r) => r.data.data),

  // ─── Admin (SYSTEM_SETTINGS_MANAGE) ──────────────────────────────────────
  adminListTiers: (params?: { target?: PlatformFeeTarget; active?: boolean }) =>
    api
      .get<R<PlatformFeeTier[]>>("/admin/platform-fee/tiers", { params })
      .then((r) => r.data.data),

  adminCreateTier: (input: PlatformFeeTierInput) =>
    api.post<R<PlatformFeeTier>>("/admin/platform-fee/tiers", input).then((r) => r.data.data),

  adminUpdateTier: (id: string, input: PlatformFeeTierInput) =>
    api.put<R<PlatformFeeTier>>(`/admin/platform-fee/tiers/${id}`, input).then((r) => r.data.data),

  adminDeleteTier: (id: string) => api.delete(`/admin/platform-fee/tiers/${id}`).then(() => undefined),

  adminSearchOwners: (type: PlatformFeeTarget, q: string) =>
    api
      .get<R<PlatformFeeOwnerCandidate[]>>("/admin/platform-fee/owners", { params: { type, q } })
      .then((r) => r.data.data),

  adminListSubscriptions: (params: {
    owner_type?: PlatformFeeTarget | "";
    state?: SubscriptionState;
    within_days?: number;
    page?: number;
    page_size?: number;
  }) =>
    api
      .get<R<Paged<PlatformSubscription>>>("/admin/platform-fee/subscriptions", {
        params: {
          ...params,
          owner_type: params.owner_type || undefined,
          state: params.state || undefined,
        },
      })
      .then((r) => r.data.data),

  adminAssign: (input: PlatformFeeAssignInput) =>
    api
      .post<R<PlatformSubscription>>("/admin/platform-fee/subscriptions", input)
      .then((r) => r.data.data),

  adminUnassign: (id: string) =>
    api.delete(`/admin/platform-fee/subscriptions/${id}`).then(() => undefined),

  adminListInvoices: (params: { subscription_id?: string; status?: PlatformInvoiceStatus | ""; page?: number; page_size?: number }) =>
    api
      .get<R<Paged<PlatformFeeInvoice>>>("/admin/platform-fee/invoices", {
        params: { ...params, status: params.status || undefined },
      })
      .then((r) => r.data.data),

  adminListPaymentReviews: (params: { status?: PaymentReviewStatus | ""; page?: number; page_size?: number }) =>
    api
      .get<R<Paged<PlatformFeePaymentReview>>>("/admin/platform-fee/payment-reviews", {
        params: { ...params, status: params.status || undefined },
      })
      .then((r) => r.data.data),

  adminResolvePaymentReview: (id: string, action: PaymentReviewAction, note?: string) =>
    api
      .post<R<PlatformFeePaymentReview>>(`/admin/platform-fee/payment-reviews/${id}/resolve`, { action, note: note || undefined })
      .then((r) => r.data.data),

  adminVerifyInvoice: (id: string) =>
    api
      .post<R<PlatformFeeInvoice>>(`/admin/platform-fee/invoices/${id}/verify`)
      .then((r) => r.data.data),
};
