/**
 * Review đối kháng web PR #27 (MAJOR): trang ví giáo viên không có test tự động — bug gốc P2
 * QA 260927 teacher là đơn "Đã huỷ" hiện "+499.000 ₫" MÀU XANH y hệt thu nhập thật (trước đây
 * dấu +/màu chỉ theo `tx.type`, bỏ qua hẳn `tx.status`), dễ khiến giáo viên tưởng đã nhận được
 * tiền cho một đơn đã huỷ. Test dưới đây khoá lại: đơn "cancelled" phải hiện trung tính, KHÔNG
 * dấu "+", KHÔNG màu xanh — nếu ai đó sau này refactor lại logic amountClassName/amountSign mà
 * quên nhánh status, suite hiện tại (không test file nào chạm wallet/page.tsx) vẫn xanh 100%.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { TeacherTransaction } from "@/services/wallet.service";

let mockTransactions: TeacherTransaction[] = [];
const emptyWallet = {
  available_balance: 0,
  total_earnings: 0,
  total_paid_out: 0,
  pending_withdrawal: 0,
  order_count: 0,
};
let mockWallet = emptyWallet;

// Thẻ mobile (Q4-T18) có test riêng; ở đây chỉ kiểm bảng để truy vấn chữ không bị trùng.
vi.mock("./transaction-card-list", () => ({ TransactionCardList: () => null }));
vi.mock("@/hooks/queries/use-wallet", () => ({
  useTeacherWallet: () => ({ data: mockWallet, isLoading: false }),
  useTeacherTransactions: () => ({
    data: {
      transactions: mockTransactions,
      total_count: mockTransactions.length,
      page: 1,
      limit: 20,
      total_pages: 1,
    },
    isLoading: false,
  }),
}));

vi.mock("./bank-info-dialog", () => ({
  BankInfoDialog: () => null,
}));

// Phase 4 (rút tiền): khối riêng, có test riêng ở withdrawal-section.test.tsx — mock no-op ở đây
// để suite review-đối-kháng PR #27 (bảng giao dịch) không phụ thuộc thêm hook rút tiền.
vi.mock("./withdrawal-section", () => ({
  WithdrawalSection: () => null,
}));

// eslint-disable-next-line import/first
import TeacherWalletPage from "./page";

function txFixture(overrides: Partial<TeacherTransaction>): TeacherTransaction {
  const amount = overrides.amount ?? 499000;
  return {
    id: `sale:${overrides.order_id ?? "order-1"}`,
    entry_type: "sale",
    direction: "in",
    order_item_id: "item-1",
    platform_fee: 0,
    net_amount: amount,
    balance_effect: amount,
    occurred_at: "2026-09-01T00:00:00Z",
    order_id: "order-1",
    order_number: "DH001",
    course_name: "Khoá test",
    course_id: "course-1",
    buyer_name: "Học viên A",
    amount,
    currency: "VND",
    type: "income",
    status: "completed",
    created_at: "2026-09-01T00:00:00Z",
    ...overrides,
  };
}

/** Đọc số tiền VND ngay sau nhãn trong dòng tóm tắt, vd "Đang chờ rút: 100.000 ₫" -> 100000. */
function amountAfter(text: string, label: string): number {
  const m = text.match(new RegExp(`${label}:\\s*(-?[\\d.]+)`));
  if (!m) throw new Error(`không thấy "${label}" trong: ${text}`);
  return Number(m[1].replace(/\./g, ""));
}

describe("/teacher/wallet — các con số số dư cộng lại được (review Phase 4, W-1)", () => {
  it("Tổng thu nhập = Đã rút + Đang chờ rút + Khả dụng, cả 4 số đều hiện trên trang", () => {
    mockTransactions = [];
    mockWallet = {
      available_balance: 885000,
      total_earnings: 1185000,
      total_paid_out: 200000,
      pending_withdrawal: 100000,
      order_count: 2,
    };
    render(<TeacherWalletPage />);

    const breakdown = screen.getByTestId("wallet-breakdown").textContent ?? "";
    const total = amountAfter(breakdown, "Tổng thu nhập");
    const paid = amountAfter(breakdown, "Đã rút");
    const pending = amountAfter(breakdown, "Đang chờ rút");
    const available = Number((screen.getByText(/^885\.000/).textContent ?? "").replace(/\D/g, ""));

    expect([total, paid, pending, available]).toEqual([1185000, 200000, 100000, 885000]);
    expect(paid + pending + available).toBe(total);
    mockWallet = emptyWallet;
  });
});

describe("/teacher/wallet — đơn huỷ không hiện như đã nhận tiền (review đối kháng PR #27)", () => {
  it("bút toán chưa có tiền (direction none, vd đơn chờ thanh toán khi lọc theo trạng thái): KHÔNG dấu '+', KHÔNG màu xanh", () => {
    mockTransactions = [txFixture({ order_id: "pending-1", status: "pending", direction: "none", net_amount: 0, balance_effect: 0 })];
    render(<TeacherWalletPage />);

    expect(screen.getByText("Chờ xử lý")).toBeTruthy();
    const amountCell = screen.getByRole("table").querySelector("td.text-right") as HTMLElement;
    expect(amountCell.textContent).toMatch(/^0/);
    expect(amountCell.textContent).not.toContain("+");
    expect(amountCell.className).not.toContain("text-green-700");
  });

  it("thu nhập (direction in): CÓ dấu '+' và màu xanh — đối chứng, không phải mọi dòng đều trung tính", () => {
    mockTransactions = [txFixture({ order_id: "completed-1", status: "completed" })];
    render(<TeacherWalletPage />);

    const amountCell = screen.getByText(/\+.*499\.000/);
    expect(amountCell.className).toContain("text-green-700");
  });

  it("đơn bị hoàn: hai dòng cùng đơn (thu nhập '+' và hoàn tiền '-' đỏ), không trùng key", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    mockTransactions = [
      txFixture({ id: "refund:item-1", entry_type: "refund", direction: "out", type: "expense", status: "refunded", balance_effect: -499000 }),
      txFixture({ id: "sale:item-1", status: "refunded" }),
    ];
    render(<TeacherWalletPage />);

    expect(screen.getByText(/-.*499\.000/).className).toContain("text-red-500");
    expect(screen.getByText(/\+.*499\.000/).className).toContain("text-green-700");
    expect(errors.mock.calls.some((c) => String(c[0]).includes("same key"))).toBe(false);
    errors.mockRestore();
  });

  it("hiện số thực nhận sau phí, kèm giá bán khi có phí", () => {
    mockTransactions = [txFixture({ amount: 500000, platform_fee: 50000, net_amount: 450000, balance_effect: 450000 })];
    render(<TeacherWalletPage />);

    expect(screen.getByRole("columnheader", { name: "THỰC NHẬN" })).toBeTruthy();
    const amountCell = screen.getByText(/\+.*450\.000/);
    expect(amountCell.textContent).toContain("Giá bán 500.000");
  });
});

describe("/teacher/wallet — bố cục mobile (Q4-T18)", () => {
  it("bảng giao dịch chỉ hiện từ md; ô tìm kiếm có nhãn đầy đủ", () => {
    mockTransactions = [txFixture({})];
    render(<TeacherWalletPage />);
    // ui Table bọc <table> trong một div cuộn riêng, nên khung ẩn/hiện theo breakpoint là cấp cha thứ hai.
    const cls = screen.getByRole("table").parentElement?.parentElement?.className.split(" ") ?? [];
    expect(cls).toContain("hidden");
    expect(cls).toContain("md:block");
    expect(screen.getByRole("textbox", { name: /Tìm theo mã giao dịch/ })).toBeTruthy();
  });
});
