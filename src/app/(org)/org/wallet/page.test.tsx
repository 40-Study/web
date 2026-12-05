/**
 * ORG-3.1: /org/wallet — số dư và lịch sử giao dịch của ví doanh thu tổ chức. Cổng theo ORG_FINANCE_VIEW (chủ tổ chức luôn
 * qua); số dư, tổng bán, tổng hoàn; dòng hoàn tiền hiện âm; phân trang gọi lại API đúng trang; không có quyền thì không gọi
 * API ví.
 */
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));

import OrgWalletPage from "./page";
import type { OrgWallet, OrgWalletTransaction } from "@/services/org-wallet.service";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";

type RequestConfig = { method: string; url: string; params?: Record<string, unknown> };

const tx = (o: Partial<OrgWalletTransaction> = {}): OrgWalletTransaction => ({
  id: "t1",
  entry_type: "sale",
  order_id: "o1",
  order_item_id: "i1",
  order_number: "ORD-001",
  course_id: "c1",
  course_name: "Lập trình Go",
  gross_amount: "499000",
  platform_fee: "49900",
  amount: "449100",
  currency: "VND",
  occurred_at: "2026-12-05T03:00:00Z",
  ...o,
});

const wallet: OrgWallet = {
  organization_id: "org-1",
  balance: "349100",
  total_sales: "449100",
  total_refunded: "100000",
  entry_count: 2,
  currency: "VND",
};

function setup(opts: { permissions?: string[]; roleName?: string; total?: number; transactions?: OrgWalletTransaction[] } = {}) {
  useAuthStore.setState({
    activeUnifiedRole: {
      id: "ur-1",
      type: "organization",
      role_name: opts.roleName ?? "ORG_ACCOUNTANT",
      organization_id: "org-1",
      display_name: "Kế toán",
    },
    activeOrg: { id: "org-1" } as never,
  });
  api.get.mockImplementation(async (url: string) => {
    if (url === "/auth/me/permissions") return { data: { message: "ok", data: { permissions: opts.permissions ?? ["ORG_FINANCE_VIEW"] } } };
    throw new Error(`GET không mong đợi: ${url}`);
  });
  const rows = opts.transactions ?? [
    tx(),
    tx({ id: "t2", entry_type: "refund", order_number: "ORD-002", gross_amount: "-100000", platform_fee: "-10000", amount: "-90000" }),
  ];
  api.request.mockImplementation(async (config: RequestConfig) => {
    const ok = (data: unknown) => ({ status: 200, data: { message: "ok", data }, headers: {} });
    if (config.url === "/organizations/org-1/wallet") return ok(wallet);
    if (config.url === "/organizations/org-1/wallet/transactions")
      return ok({ transactions: rows, total_count: opts.total ?? rows.length, page: config.params?.page ?? 1, limit: 20, total_pages: 1 });
    throw new Error(`request không mong đợi: ${config.method} ${config.url}`);
  });
}

const walletCalls = () => api.request.mock.calls.map(([c]) => c as RequestConfig).filter((c) => c.url.includes("/wallet"));

describe("/org/wallet", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.request.mockReset();
    useAuthStore.setState({ sessionStatus: "authenticated", isAuthenticated: true, user: { id: "u-1" } as never });
  });

  it("không có quyền tài chính: báo không có quyền, không gọi API ví", async () => {
    setup({ permissions: ["ORG_CLASSES_VIEW"], roleName: "ORG_ACADEMIC" });
    renderWithProviders(<OrgWalletPage />);
    expect(await screen.findByText("Bạn không có quyền xem ví tổ chức")).toBeTruthy();
    expect(walletCalls()).toHaveLength(0);
  });

  it("hiện số dư, tổng bán, tổng hoàn và các dòng giao dịch (hoàn tiền là dòng âm)", async () => {
    setup();
    renderWithProviders(<OrgWalletPage />);
    expect(await screen.findByText("Ví tổ chức")).toBeTruthy();
    expect(await screen.findByText(/349\.100/)).toBeTruthy();
    await screen.findByText("ORD-001");
    expect(screen.getByText("Bán khoá học")).toBeTruthy();
    expect(screen.getByText("Hoàn tiền")).toBeTruthy();
    expect(screen.getByText(/-90\.000/)).toBeTruthy();
  });

  it("chủ tổ chức vào được kể cả khi không có quyền riêng lẻ", async () => {
    setup({ roleName: "ORG_OWNER", permissions: [] });
    renderWithProviders(<OrgWalletPage />);
    expect(await screen.findByText("ORD-001")).toBeTruthy();
  });

  it("chưa có giao dịch: báo rỗng", async () => {
    setup({ transactions: [], total: 0 });
    renderWithProviders(<OrgWalletPage />);
    expect(await screen.findByText("Chưa có giao dịch")).toBeTruthy();
  });

  it("nhiều trang: bấm Sau gọi lại API với page=2", async () => {
    setup({ total: 45 });
    renderWithProviders(<OrgWalletPage />);
    await screen.findByText("ORD-001");
    await userEvent.click(screen.getByRole("button", { name: "Sau" }));
    await waitFor(() => expect(walletCalls().some((c) => c.url.endsWith("/transactions") && c.params?.page === 2)).toBe(true));
  });
});
