/**
 * G19: chuỗi ngày học + mua thẻ đóng băng (Idempotency-Key ổn định khi thử lại, 409 INSUFFICIENT_COINS).
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";
import { useAuthStore } from "@/stores/auth.store";

const svc = vi.hoisted(() => ({ getMine: vi.fn(), purchaseFreeze: vi.fn() }));
vi.mock("@/services/streak.service", () => ({ streakService: svc }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { StreakPanel } from "./streak-panel";

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <StreakPanel />
    </QueryClientProvider>
  );
}

const keyOf = (call: number) => svc.purchaseFreeze.mock.calls[call]?.[0] as string;

beforeEach(() => {
  svc.getMine.mockReset().mockResolvedValue({ current_streak: 6, longest_streak: 14, freeze_count: 1, freeze_price_coins: 50 });
  svc.purchaseFreeze.mockReset();
  useAuthStore.setState({ isAuthenticated: true, activeRole: "STUDENT" });
});

describe("StreakPanel", () => {
  it("hiện chuỗi hiện tại, dài nhất, số thẻ và giá", async () => {
    renderPanel();
    expect((await screen.findByTestId("current-streak")).textContent).toBe("6 ngày");
    expect(screen.getByText("Dài nhất: 14 ngày")).toBeTruthy();
    expect(screen.getByTestId("freeze-count").textContent).toBe("1 thẻ");
    expect(screen.getByRole("button", { name: "Mua thêm (50 xu)" })).toBeTruthy();
  });

  it("409 thiếu xu -> báo dưới nút; thử lại dùng CÙNG key; mua xong -> số thẻ tăng, lần sau key MỚI", async () => {
    svc.purchaseFreeze
      .mockRejectedValueOnce(new ApiError(409, "INSUFFICIENT_COINS", "INSUFFICIENT_COINS"))
      .mockResolvedValueOnce({ freeze_count: 2, coin_balance: 10 })
      .mockResolvedValueOnce({ freeze_count: 3, coin_balance: 0 });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Mua thêm (50 xu)" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Bạn không đủ xu. Nạp thêm xu rồi thử lại.");

    svc.getMine.mockResolvedValue({ current_streak: 6, longest_streak: 14, freeze_count: 2, freeze_price_coins: 50 });
    fireEvent.click(screen.getByRole("button", { name: "Mua thêm (50 xu)" }));
    await waitFor(() => expect(screen.getByTestId("freeze-count").textContent).toBe("2 thẻ"));
    expect(keyOf(1)).toBe(keyOf(0));
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Mua thêm (50 xu)" }));
    await waitFor(() => expect(svc.purchaseFreeze).toHaveBeenCalledTimes(3));
    expect(keyOf(2)).not.toBe(keyOf(0));
  });
});
