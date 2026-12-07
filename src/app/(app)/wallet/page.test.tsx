/**
 * G18: ví chi tiêu học viên (GET /wallet/me, /wallet/transactions). Nhãn giao dịch tiếng Việt, không lộ
 * `description` tiếng Anh của backend ("Course purchase").
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const wallet = vi.hoisted(() => ({ getWallet: vi.fn(), getTransactions: vi.fn() }));
vi.mock("@/services/wallet.service", () => ({ walletService: wallet }));

import WalletPage from "./page";

const tx = (over: Record<string, unknown>) => ({
  id: "t1",
  order_number: "ORD-1",
  amount: 499000,
  currency: "VND",
  type: "expense",
  status: "completed",
  description: "Course purchase",
  created_at: "2026-11-20T03:00:00Z",
  paid_at: "2026-11-20T03:05:00Z",
  ...over,
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <WalletPage />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  wallet.getWallet.mockReset().mockResolvedValue({ user_id: "u", total_spent: 998000, currency: "VND", order_count: 2 });
  wallet.getTransactions.mockReset().mockResolvedValue({
    transactions: [tx({}), tx({ id: "t2", order_number: "ORD-2", type: "income", status: "refunded", description: "Order refund" })],
    total_count: 2,
    page: 1,
    limit: 20,
    total_pages: 1,
  });
});

describe("WalletPage", () => {
  it("hiện tổng đã chi, số đơn và lịch sử với nhãn tiếng Việt", async () => {
    renderPage();
    expect((await screen.findByTestId("wallet-total")).textContent).toContain("998.000");
    expect(screen.getByText("2")).toBeTruthy();
    expect(await screen.findByText("Mua khoá học")).toBeTruthy();
    expect(screen.getByText("Hoàn tiền đơn hàng")).toBeTruthy();
    expect(screen.queryByText("Course purchase")).toBeNull();
    expect(wallet.getTransactions).toHaveBeenCalledWith({ page: 1, limit: 20 });
  });

  it("nhiều trang -> bấm Sau gọi trang 2", async () => {
    wallet.getTransactions.mockResolvedValue({ transactions: [tx({})], total_count: 30, page: 1, limit: 20, total_pages: 2 });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Sau" }));
    await waitFor(() => expect(wallet.getTransactions).toHaveBeenLastCalledWith({ page: 2, limit: 20 }));
  });

  it("chỉ đơn đã thanh toán là khoản trừ; huỷ/hết hạn/chờ không có dấu trừ và trạng thái được dịch", async () => {
    wallet.getTransactions.mockResolvedValue({
      transactions: [
        tx({ id: "a", order_number: "ORD-PAID", amount: 100000 }),
        tx({ id: "b", order_number: "ORD-CANCELLED", amount: 99000, status: "cancelled", paid_at: undefined }),
        tx({ id: "c", order_number: "ORD-EXPIRED", amount: 749000, status: "expired", paid_at: undefined }),
        tx({ id: "d", order_number: "ORD-PENDING", amount: 50000, status: "pending", paid_at: undefined }),
      ],
      total_count: 4, page: 1, limit: 20, total_pages: 1,
    });
    renderPage();
    const rows = await screen.findAllByTestId("wallet-tx");
    const byOrder = (code: string) => rows.find((r) => r.textContent?.includes(code))!;

    expect(byOrder("ORD-PAID").textContent).toMatch(/-\s*100\.000/);
    for (const code of ["ORD-CANCELLED", "ORD-EXPIRED", "ORD-PENDING"]) {
      expect(byOrder(code).textContent).not.toMatch(/-\s*\d/);
    }
    expect(byOrder("ORD-EXPIRED").textContent).toContain("Đã hết hạn");
    expect(byOrder("ORD-EXPIRED").textContent).not.toContain("expired");
  });
});
