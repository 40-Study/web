/**
 * Admin CRUD phần thưởng đổi xu (C3). Trạng thái bật/tắt đọc thẳng `is_active` (backend PR #170); chỉ suy từ
 * GET /coins/rewards khi response admin thiếu field (backend cũ).
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const admin = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }));
const pub = vi.hoisted(() => ({ list: vi.fn(), redeem: vi.fn() }));
const vouchers = vi.hoisted(() => ({ getAllVouchers: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/admin-coin-reward.service", () => ({ adminCoinRewardService: admin }));
vi.mock("@/services/coin-reward.service", () => ({ coinRewardService: pub }));
vi.mock("@/services/voucher.service", () => ({ voucherService: vouchers }));
vi.mock("sonner", () => ({ toast }));

import AdminCoinRewardsPage from "./page";

const ROWS = [
  { id: "on", voucher_id: "v1", title: "Giảm 20%", description: "", coin_cost: 200, stock: null, is_active: true },
  { id: "off", voucher_id: "v2", title: "Áo thun", description: "", coin_cost: 900, stock: 3, is_active: false },
];
/** Shape backend cũ (trước PR #170): không có is_active. */
const LEGACY_ROWS = ROWS.map(({ is_active: _ignored, ...r }) => r);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminCoinRewardsPage />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  Object.values(admin).forEach((f) => f.mockReset());
  admin.list.mockResolvedValue(ROWS);
  pub.list.mockReset().mockResolvedValue([ROWS[0]]);
  vouchers.getAllVouchers.mockReset().mockResolvedValue({ vouchers: [{ id: "v9", code: "FTX9", name: "Giảm 9%", is_active: true }] });
  toast.error.mockReset();
});

describe("AdminCoinRewardsPage", () => {
  it("đọc thẳng is_active, không gọi danh sách công khai; kho null = Không giới hạn", async () => {
    // Danh sách công khai cố tình nói ngược lại: nếu trang còn suy từ nó thì test này đỏ.
    pub.list.mockResolvedValue([ROWS[1]]);
    renderPage();
    const rows = await screen.findAllByTestId("coin-reward-row");
    expect(within(rows[0]).getByText("Đang bật")).toBeTruthy();
    expect(within(rows[0]).getByText("Không giới hạn")).toBeTruthy();
    expect(within(rows[1]).getByText("Đang tắt")).toBeTruthy();
    expect(pub.list).not.toHaveBeenCalled();
  });

  it("backend cũ thiếu is_active -> suy từ danh sách công khai", async () => {
    admin.list.mockResolvedValue(LEGACY_ROWS);
    renderPage();
    const rows = await screen.findAllByTestId("coin-reward-row");
    expect(within(rows[0]).getByText("Đang bật")).toBeTruthy();
    expect(within(rows[1]).getByText("Đang tắt")).toBeTruthy();
    expect(pub.list).toHaveBeenCalledTimes(1);
  });

  it("backend cũ + danh sách công khai lỗi -> trạng thái 'Không rõ', trang vẫn hiện", async () => {
    admin.list.mockResolvedValue(LEGACY_ROWS);
    pub.list.mockRejectedValue(new Error("x"));
    renderPage();
    expect((await screen.findAllByText("Không rõ")).length).toBe(2);
  });

  it("tạo: chọn voucher + nhập tên/giá -> POST đúng body", async () => {
    admin.create.mockResolvedValue({ ...ROWS[0], id: "new" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Thêm phần thưởng/ }));
    const select = await screen.findByLabelText("Voucher cấp khi đổi");
    await screen.findByRole("option", { name: "FTX9 · Giảm 9%" });
    fireEvent.change(select, { target: { value: "v9" } });
    fireEvent.change(screen.getByLabelText("Tên phần thưởng"), { target: { value: "Voucher 9%" } });
    fireEvent.change(screen.getByLabelText("Giá (xu)"), { target: { value: "150" } });
    fireEvent.change(screen.getByLabelText("Kho"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo" }));
    await waitFor(() =>
      expect(admin.create).toHaveBeenCalledWith({ voucher_id: "v9", title: "Voucher 9%", description: undefined, coin_cost: 150, stock: 10 })
    );
  });

  it("sửa: tắt món -> PATCH chỉ is_active", async () => {
    admin.update.mockResolvedValue(ROWS[0]);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Sửa Giảm 20%" }));
    fireEvent.click(screen.getByLabelText(/Đang bật/));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(admin.update).toHaveBeenCalledWith("on", { is_active: false }));
  });

  it("xoá: xác nhận -> DELETE", async () => {
    admin.remove.mockResolvedValue({ message: "success" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Xoá Áo thun" }));
    fireEvent.click(screen.getByRole("button", { name: "Xoá" }));
    await waitFor(() => expect(admin.remove).toHaveBeenCalledWith("off"));
  });

  it("400 khi tạo -> câu tiếng Việt", async () => {
    renderPage();
    await screen.findAllByTestId("coin-reward-row");
    admin.create.mockRejectedValue(new ApiError(400, "ERR_VALIDATION", "ERR_VALIDATION"));
    fireEvent.click(screen.getByRole("button", { name: /Thêm phần thưởng/ }));
    const select = await screen.findByLabelText("Voucher cấp khi đổi");
    await screen.findByRole("option", { name: "FTX9 · Giảm 9%" });
    fireEvent.change(select, { target: { value: "v9" } });
    fireEvent.change(screen.getByLabelText("Tên phần thưởng"), { target: { value: "X" } });
    fireEvent.change(screen.getByLabelText("Giá (xu)"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Dữ liệu không hợp lệ hoặc voucher không tồn tại."));
  });
});
