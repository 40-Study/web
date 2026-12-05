/**
 * /admin/reports must read the REAL platform revenue report (useAdminRevenueReport), not the
 * caller's own wallet transactions (useWalletTransactions) — the bug this phase replaces
 * (qa-260927-admin.md: "/admin/reports = ví của admin, không phải doanh thu nền tảng").
 */

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import AdminReportsPage from "./page";

let mockFeePercent: number | string = 5;

vi.mock("@/hooks/queries/use-admin-reports", () => ({
  useAdminRevenueReport: () => ({
    data: {
      gross_revenue: 1746400,
      refund_amount: 249000,
      net_revenue: 1497400,
      platform_fee_amount: 87320,
      teacher_share_amount: 1210080, // net 1.497.400 − phí 87.320 − phần tổ chức 200.000
      org_share_amount: 200000,
      transaction_count: 7,
      completed_count: 4,
      refunded_count: 1,
      success_rate: 80,
      currency: "VND",
      by_status: {
        pending: 0,
        processing: 1,
        completed: 4,
        failed: 0,
        refunded: 1,
        cancelled: 1,
        expired: 0,
      },
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  usePlatformFeeSetting: () => ({ data: { platform_fee_percent: mockFeePercent }, isLoading: false }),
}));

describe("AdminReportsPage — real platform revenue report", () => {
  beforeEach(() => {
    mockFeePercent = 5;
    useAuthStore.setState({
      sessionStatus: "authenticated",
      permissions: ["SYSTEM_SETTINGS_MANAGE"],
    } as Partial<ReturnType<typeof useAuthStore.getState>>);
  });

  it("renders gross/refund/net/platform-fee/teacher-share from the real report, not wallet data", () => {
    render(<AdminReportsPage />);

    // gross_revenue = 1,746,400 (not the wallet-transactions-derived number the old page computed)
    // getByText throws if not found, so a truthy result already proves presence.
    expect(screen.getByText(/1\.746\.400/)).toBeTruthy();
    // refund_amount is a REAL field now, not "cancelled" mislabeled as refunded.
    expect(screen.getByText(/249\.000/)).toBeTruthy();
    // platform_fee_amount / teacher_share_amount — new fields from decision #2.
    expect(screen.getByText(/87\.320/)).toBeTruthy();
    expect(screen.getByText(/1\.210\.080/)).toBeTruthy();
    expect(screen.getByText(/200\.000/)).toBeTruthy();
    expect(screen.getByText("80,0%")).toBeTruthy();
  });

  it("ADM-L6: nhãn 'ròng' nói rõ là sau hoàn tiền và chưa trừ phí nền tảng, cạnh dòng phí", () => {
    render(<AdminReportsPage />);
    expect(screen.getByText("Doanh thu ròng (sau hoàn tiền)")).toBeTruthy();
    expect(screen.getByText("Sau hoàn tiền, trước phí nền tảng.")).toBeTruthy();
    expect(screen.queryByText("Doanh thu ròng")).toBeNull();
  });

  it("hint 'Phần giảng viên' là ròng trừ phí, và trang ghi rõ số liệu tính theo đơn tạo trong kỳ", () => {
    render(<AdminReportsPage />);
    expect(screen.getByText("Doanh thu ròng trừ phí nền tảng và phần của tổ chức.")).toBeTruthy();
    expect(screen.getByText("Số liệu tính theo đơn tạo trong kỳ đã chọn.")).toBeTruthy();
    expect(screen.queryByText("Doanh thu gộp trừ phí nền tảng.")).toBeNull();
  });

  it("shows the configured platform fee percentage read-only, with a link to /admin/settings", () => {
    render(<AdminReportsPage />);
    expect(screen.getByText("5%")).toBeTruthy();

    // Phase 5: nơi sửa duy nhất là /admin/settings — trang báo cáo không còn nút Sửa/ô nhập.
    const link = screen.getByRole("link", { name: /Cấu hình hệ thống/ });
    expect(link.getAttribute("href")).toBe("/admin/settings");
    expect(screen.queryByRole("button", { name: "Sửa" })).toBeNull();
    expect(screen.queryByRole("spinbutton")).toBeNull();
  });

  it("QA-C-08/C-12: trạng thái 'processing' cùng nhãn với trang Đơn hàng; tiền dạng '1.746.400 ₫' (formatCurrency, Q6-T06)", () => {
    render(<AdminReportsPage />);
    expect(screen.getByText("Đang chờ chuyển khoản")).toBeTruthy();
    expect(screen.queryByText("Đang xử lý")).toBeNull();
    expect(screen.getByText("1.746.400 ₫")).toBeTruthy();
  });

  it("QA7-A07: phí nền tảng thập phân dùng dấu phẩy vi-VN ('12,5%'), không phải '12.5%'", () => {
    mockFeePercent = "12.50"; // backend mã hoá decimal thành chuỗi
    render(<AdminReportsPage />);
    expect(screen.getByText("12,5%")).toBeTruthy();
    expect(screen.queryByText("12.5%")).toBeNull();
  });

  it("hides the fee card without SYSTEM_SETTINGS_MANAGE (the fee endpoint would 403)", () => {
    useAuthStore.setState({ permissions: [] } as Partial<
      ReturnType<typeof useAuthStore.getState>
    >);
    render(<AdminReportsPage />);
    expect(screen.queryByText("5%")).toBeNull();
    expect(screen.queryByRole("link", { name: /Cấu hình hệ thống/ })).toBeNull();
  });
});
