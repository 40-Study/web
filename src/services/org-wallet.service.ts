/**
 * Ví doanh thu của tổ chức (ORG-3.1, backend API_DOCUMENTATION.md §3e), chỉ đọc. Tiền là decimal dạng chuỗi JSON
 * ("449100"): luôn Number(x) trước khi định dạng.
 */

import { businessRequest } from "./business-request";

export interface OrgWallet {
  organization_id: string;
  /** Số dư = tổng đã bán − tổng đã hoàn, phần tổ chức nhận sau phí sàn. */
  balance: string;
  total_sales: string;
  total_refunded: string;
  entry_count: number;
  currency: string;
}

export type OrgWalletEntryType = "sale" | "refund";

export interface OrgWalletTransaction {
  id: string;
  entry_type: OrgWalletEntryType;
  order_id: string;
  order_item_id: string;
  order_number: string;
  course_id: string;
  course_name: string;
  /** Giá item, phí sàn và phần tổ chức nhận; âm khi entry_type = "refund". */
  gross_amount: string;
  platform_fee: string;
  amount: string;
  currency: string;
  occurred_at: string;
}

export interface OrgWalletTransactionPage {
  transactions: OrgWalletTransaction[];
  total_count: number;
  page: number;
  limit: number;
  total_pages: number;
}

const base = (orgId: string) => `/organizations/${orgId}/wallet`;

export const orgWalletService = {
  getWallet: (orgId: string) => businessRequest<OrgWallet>({ method: "GET", url: base(orgId) }),

  listTransactions: (orgId: string, page: number, limit: number) =>
    businessRequest<OrgWalletTransactionPage>({
      method: "GET",
      url: `${base(orgId)}/transactions`,
      params: { page, limit },
    }).then((r) => ({ ...r, transactions: r.transactions ?? [] })),
};
