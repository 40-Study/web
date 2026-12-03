/**
 * Q8-T03: "Xuất CSV" phải khớp bảng đang xem (cùng ô tìm kiếm), và cột "Thực nhận" có dấu cộng ra đúng tổng thu nhập.
 * Dữ liệu đi qua walletService thật (mock ở mức service).
 */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TeacherTransaction } from "@/services/wallet.service";

const downloadCsv = vi.fn();
const getTeacherTransactions = vi.fn();

vi.mock("@/lib/csv-export", async (orig) => ({
  ...(await orig<typeof import("@/lib/csv-export")>()),
  downloadCsv: (name: string, csv: string) => downloadCsv(name, csv),
}));
vi.mock("@/services/wallet.service", () => ({
  walletService: { getTeacherTransactions: (...args: unknown[]) => getTeacherTransactions(...args) },
}));
vi.mock("./transaction-card-list", () => ({ TransactionCardList: () => null }));
vi.mock("./bank-info-dialog", () => ({ BankInfoDialog: () => null }));
vi.mock("./withdrawal-section", () => ({ WithdrawalSection: () => null }));
vi.mock("@/hooks/queries/use-wallet", () => ({
  useTeacherWallet: () => ({ data: undefined, isLoading: false }),
  useTeacherTransactions: () => ({ data: { transactions: [], total_count: 0, page: 1, limit: 20, total_pages: 1 }, isLoading: false }),
}));

// eslint-disable-next-line import/first
import TeacherWalletPage from "./page";

function tx(overrides: Partial<TeacherTransaction>): TeacherTransaction {
  return {
    id: `sale:${overrides.order_id ?? "o"}`,
    entry_type: "sale",
    direction: "in",
    order_item_id: "i",
    platform_fee: 10000,
    net_amount: 90000,
    balance_effect: 90000,
    occurred_at: "2026-09-01T00:00:00Z",
    order_id: "o",
    order_number: "DH-OK",
    course_name: "Python cho Người mới",
    course_id: "c",
    buyer_name: "Lê Văn C",
    amount: 100000,
    currency: "VND",
    type: "income",
    status: "completed",
    created_at: "2026-09-01T00:00:00Z",
    ...overrides,
  };
}

const ALL = [
  tx({ order_id: "1", order_number: "DH-OK" }),
  tx({ order_id: "2", order_number: "DH-HOAN", status: "refunded" }),
  tx({ order_id: "2", id: "refund:2", order_number: "DH-HOAN", status: "refunded", entry_type: "refund", direction: "out", type: "expense", balance_effect: -90000 }),
  tx({ order_id: "3", order_number: "DH-KHAC", course_name: "Git cơ bản", buyer_name: "Trần Thị D" }),
];

async function exportedCsv(): Promise<string> {
  fireEvent.click(screen.getByRole("button", { name: /Xuất CSV/ }));
  await waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1));
  return downloadCsv.mock.calls[0][1] as string;
}

describe("/teacher/wallet — Xuất CSV khớp bảng (Q8-T03)", () => {
  beforeEach(() => {
    downloadCsv.mockClear();
    getTeacherTransactions.mockReset();
    getTeacherTransactions.mockResolvedValue({ transactions: ALL, total_count: 3, page: 1, limit: 100, total_pages: 1 });
  });

  it("cột Thực nhận có dấu: cộng lại ra đúng tổng thu nhập (dòng hoàn tiền trừ lại phần đã ghi có)", async () => {
    render(<TeacherWalletPage />);
    const lines = (await exportedCsv()).trim().split(/\r?\n/);
    expect(lines[0]).toContain("Thực nhận");
    expect(lines).toHaveLength(5);
    const net = lines.slice(1).map((l) => Number(l.split(",").at(-2)?.replace(/"/g, "")));
    expect(net).toEqual([90000, 90000, -90000, 90000]);
    expect(net.reduce((a, b) => a + b, 0)).toBe(180000);
    expect(lines[3]).toContain("Hoàn tiền");
  });

  it("áp dụng ô tìm kiếm (không dấu): 'nguoi moi' chỉ còn đơn khoá Python", async () => {
    render(<TeacherWalletPage />);
    fireEvent.change(screen.getByLabelText(/Tìm theo mã giao dịch/), { target: { value: "nguoi moi" } });
    const csv = await exportedCsv();
    expect(csv).toContain("DH-OK");
    expect(csv).not.toContain("DH-KHAC");
  });
});
