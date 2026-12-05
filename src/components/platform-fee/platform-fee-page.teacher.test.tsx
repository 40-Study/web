/**
 * Trang Phí sàn của giảng viên chưa được gán mức: giải thích trạng thái, cho xem các mức/kỳ đang mở, lịch sử hoá đơn
 * và cách đóng phí. Khi đã được gán thì hiện hạn, chọn kỳ và hoá đơn như cũ.
 */
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { useAuthStore } from "@/stores/auth.store";
import { ApiError } from "@/lib/errors";
import { PlatformFeePage } from "./platform-fee-page";
import type { PlatformFeeMy, PlatformFeeTier } from "@/services/platform-fee.service";

const state = vi.hoisted(() => ({ getMy: vi.fn(), getTiers: vi.fn(), listInvoices: vi.fn() }));
vi.mock("@/services/platform-fee.service", async (orig) => {
  const actual = await orig<typeof import("@/services/platform-fee.service")>();
  return {
    ...actual,
    platformFeeService: { ...actual.platformFeeService, getMy: state.getMy, getMyTiers: state.getTiers, listMyInvoices: state.listInvoices },
  };
});
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

const TIER: PlatformFeeTier = {
  id: "tier-1",
  target: "TEACHER",
  name: "Giảng viên cơ bản",
  scale: "<= 50 học viên",
  monthly_price: 500000,
  quarterly_price: 1350000,
  yearly_price: 4800000,
  is_active: true,
  options: [
    { period: "MONTHLY", months: 1, amount: 500000, monthly_equivalent: 500000, saving: 0 },
    { period: "QUARTERLY", months: 3, amount: 1350000, monthly_equivalent: 450000, saving: 150000 },
    { period: "YEARLY", months: 12, amount: 4800000, monthly_equivalent: 400000, saving: 1200000 },
  ],
};

const UNASSIGNED: PlatformFeeMy = { owner_type: "TEACHER", owner_id: "t1", owner_name: "Nguyễn Văn A", enforced: false, subscription: null };
const ASSIGNED: PlatformFeeMy = {
  owner_type: "TEACHER",
  owner_id: "t1",
  enforced: true,
  subscription: {
    id: "s1", owner_type: "TEACHER", owner_id: "t1", tier: TIER, period: "MONTHLY", status: "ACTIVE", locked: false,
    paid_until: "2026-12-20T00:00:00Z", days_left: 15,
  },
};

beforeEach(() => {
  useAuthStore.setState({
    isAuthenticated: true,
    sessionStatus: "authenticated",
    activeRole: "TEACHER",
    user: { id: "t1", email: "t1@demo.com", name: "T1" },
  } as never);
  state.getMy.mockReset().mockResolvedValue(UNASSIGNED);
  state.getTiers.mockReset().mockResolvedValue([TIER]);
  state.listInvoices.mockReset().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 10 });
});

describe("Trang Phí sàn — giảng viên chưa được gán mức", () => {
  it("nói rõ trạng thái, liệt kê mức/kỳ đang mở kèm giá, và giải thích cách đóng phí", async () => {
    renderWithQuery(<PlatformFeePage />);

    const status = await screen.findByRole("region", { name: "Trạng thái phí sàn" });
    expect(status.textContent).toContain("Nguyễn Văn A");
    expect(status.textContent).toContain("không phải đóng phí và không bị khoá");
    expect(status.textContent).toContain("Chưa áp phí");

    const tiers = await screen.findByRole("region", { name: "Các mức phí" });
    expect(tiers.textContent).toContain("Giảng viên cơ bản");
    expect(tiers.textContent).toMatch(/500\.000/);
    expect(tiers.textContent).toMatch(/4\.800\.000/);
    expect(tiers.textContent).toMatch(/tiết kiệm.*1\.200\.000/);
    // Chưa được gán thì chưa có gì để trả: không nút Thanh toán.
    expect(screen.queryByRole("button", { name: /Thanh toán/ })).toBeNull();

    expect(screen.getByRole("region", { name: "Cách đóng phí sàn" })).toBeTruthy();
    expect(await screen.findByText("Chưa có hoá đơn")).toBeTruthy();
  });

  it("chưa có mức phí nào được tạo: giải thích thay vì để trống", async () => {
    state.getTiers.mockResolvedValue([]);
    renderWithQuery(<PlatformFeePage />);
    expect(await screen.findByText("Chưa có mức phí nào được mở")).toBeTruthy();
  });

  it("vẫn hiện lịch sử hoá đơn cũ (đã bỏ áp phí sau khi từng đóng)", async () => {
    state.listInvoices.mockResolvedValue({
      items: [{ id: "i1", tier_name: "Giảng viên cơ bản", period: "MONTHLY", months: 1, amount: 500000, status: "PAID", payment_code: "PF9", created_at: "2026-10-01T00:00:00Z", period_end: "2026-11-01T00:00:00Z" }],
      total: 1, page: 1, page_size: 10,
    });
    renderWithQuery(<PlatformFeePage />);
    expect(await screen.findByText(/Mã PF9/)).toBeTruthy();
  });
});

describe("Trang Phí sàn — giảng viên đã được gán mức", () => {
  it("hiện hạn, chọn kỳ thanh toán, lịch sử và cách đóng; không gọi danh sách mức mở", async () => {
    state.getMy.mockResolvedValue(ASSIGNED);
    renderWithQuery(<PlatformFeePage />);
    expect(await screen.findByRole("region", { name: "Trạng thái phí sàn" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Thanh toán 3 tháng" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Cách đóng phí sàn" })).toBeTruthy();
    expect(await screen.findByText("Chưa có hoá đơn")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Các mức phí" })).toBeNull();
  });
});

describe("Trang Phí sàn — máy chủ bản cũ chưa có route xem mức phí", () => {
  it("404 của danh sách mức phí là trạng thái rỗng, không phải khung lỗi 'Không thể tải dữ liệu'", async () => {
    state.getTiers.mockRejectedValue(new ApiError(404, "NOT_FOUND", "Not found"));
    renderWithQuery(<PlatformFeePage />);
    expect(await screen.findByText("Chưa có mức phí nào được mở")).toBeTruthy();
    expect(screen.queryByText(/Không thể tải dữ liệu/)).toBeNull();
    expect(state.getTiers).toHaveBeenCalledTimes(1);
  });
});
