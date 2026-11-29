/**
 * G21: đổi xu lấy voucher. Idempotency-Key ổn định khi thử lại cùng một lần đổi, đổi mới sau khi thành công;
 * các mã 409 của contract C3 hiện câu tiếng Việt.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, ForbiddenError } from "@/lib/errors";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import { useAuthStore } from "@/stores/auth.store";

const svc = vi.hoisted(() => ({ list: vi.fn(), redeem: vi.fn() }));
vi.mock("@/services/coin-reward.service", () => ({ coinRewardService: svc }));

import { CoinRewardStore } from "./coin-reward-store";

const REWARDS = [
  { id: "rw1", voucher_id: "v1", title: "Giảm 20%", description: "Cho mọi khoá", coin_cost: 200, stock: null },
  { id: "rw2", voucher_id: "v2", title: "Áo thun", description: "", coin_cost: 900, stock: 0 },
];

function renderStore(balance = 1000) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CoinRewardStore balance={balance} />
    </QueryClientProvider>
  );
}

const keyOf = (call: number) => svc.redeem.mock.calls[call]?.[1] as string;

beforeEach(() => {
  svc.list.mockReset().mockResolvedValue(REWARDS);
  svc.redeem.mockReset();
  useAuthStore.setState({ isAuthenticated: true, activeRole: "STUDENT" });
});

describe("CoinRewardStore", () => {
  it("món hết hàng (stock 0) bị khoá; stock null là không giới hạn", async () => {
    renderStore();
    expect(await screen.findByText("Không giới hạn")).toBeTruthy();
    const soldOut = screen.getByRole("button", { name: "Đổi Áo thun" }) as HTMLButtonElement;
    expect(soldOut.disabled).toBe(true);
    expect(soldOut.textContent).toBe("Hết hàng");
  });

  it("thiếu xu (409) rồi thử lại -> CÙNG key; thành công -> hiện mã voucher; lần đổi sau -> key MỚI", async () => {
    svc.redeem
      .mockRejectedValueOnce(new ApiError(409, "INSUFFICIENT_COINS", "INSUFFICIENT_COINS"))
      .mockResolvedValueOnce({ user_voucher_id: "uv1", voucher_code: "FTX-20OFF", coin_balance: 800 })
      .mockResolvedValueOnce({ user_voucher_id: "uv2", voucher_code: "FTX-20OFF-2", coin_balance: 600 });
    renderStore();
    fireEvent.click(await screen.findByRole("button", { name: "Đổi Giảm 20%" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đổi" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Bạn không đủ xu. Nạp thêm xu rồi thử lại.");

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect((await screen.findByTestId("voucher-code")).textContent).toBe("FTX-20OFF");
    expect(svc.redeem).toHaveBeenCalledTimes(2);
    expect(keyOf(0)).toMatch(/^[0-9a-f-]{36}$/);
    expect(keyOf(1)).toBe(keyOf(0));

    fireEvent.click(screen.getByRole("button", { name: "Xong" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đổi Giảm 20%" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đổi" }));
    await waitFor(() => expect(svc.redeem).toHaveBeenCalledTimes(3));
    expect(keyOf(2)).not.toBe(keyOf(0));
  });

  it("lỗi mạng, đóng hộp thoại rồi mở lại cùng món -> vẫn gửi lại đúng key cũ", async () => {
    svc.redeem.mockRejectedValueOnce(new Error("Network Error")).mockResolvedValueOnce({
      user_voucher_id: "uv1",
      voucher_code: "FTX",
      coin_balance: 1,
    });
    renderStore();
    fireEvent.click(await screen.findByRole("button", { name: "Đổi Giảm 20%" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đổi" }));
    await screen.findByRole("alert");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.click(await screen.findByRole("button", { name: "Đổi Giảm 20%" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đổi" }));
    await screen.findByTestId("voucher-code");
    expect(keyOf(1)).toBe(keyOf(0));
  });

  it("hết hàng (409 OUT_OF_STOCK) -> báo hết, tải lại danh sách quà", async () => {
    svc.redeem.mockRejectedValueOnce(new ApiError(409, "OUT_OF_STOCK", "OUT_OF_STOCK"));
    renderStore();
    fireEvent.click(await screen.findByRole("button", { name: "Đổi Giảm 20%" }));
    const listCalls = svc.list.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đổi" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Phần quà này đã hết.");
    await waitFor(() => expect(svc.list.mock.calls.length).toBeGreaterThan(listCalls));
  });
});

describe("liveGameErrorMessage — mã 409 của C3", () => {
  it.each([
    ["VOUCHER_ALREADY_OWNED", "Bạn đã có voucher này trong ví."],
    ["REWARD_UNAVAILABLE", "Phần quà tạm ngừng đổi (voucher gốc đã tắt hoặc hết hạn)."],
    ["OUT_OF_STOCK", "Phần quà này đã hết."],
    ["INSUFFICIENT_COINS", "Bạn không đủ xu. Nạp thêm xu rồi thử lại."],
  ])("%s", (code, text) => {
    expect(liveGameErrorMessage(new ApiError(409, code, code), "fallback")).toBe(text);
  });

  it("403 qua ForbiddenError: mã nằm ở message", () => {
    expect(liveGameErrorMessage(new ForbiddenError("COIN_WALLET_NOT_FOR_PARENT"), "fallback")).toBe(
      "Tài khoản phụ huynh không dùng ví xu."
    );
  });

  it("lỗi lạ -> câu dự phòng, không lộ message thô", () => {
    expect(liveGameErrorMessage(new ApiError(500, "ERR_INTERNAL", "boom"), "Thử lại sau.")).toBe("Thử lại sau.");
  });
});
