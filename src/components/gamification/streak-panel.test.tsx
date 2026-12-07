/**
 * Chuỗi ngày học ở trang Xu: chỉ hiện chuỗi; thẻ đóng băng đã ngừng bán nên không có nút mua và không gọi API mua.
 */
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";

const svc = vi.hoisted(() => ({ getMine: vi.fn() }));
vi.mock("@/services/streak.service", () => ({ streakService: svc }));

import { StreakPanel } from "./streak-panel";

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <StreakPanel />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  svc.getMine.mockReset().mockResolvedValue({ current_streak: 6, longest_streak: 14, freeze_count: 1, freeze_price_coins: 50 });
  useAuthStore.setState({ isAuthenticated: true, activeRole: "STUDENT" });
});

describe("StreakPanel", () => {
  it("hiện chuỗi hiện tại và dài nhất, không bán thẻ đóng băng dù còn thẻ cũ", async () => {
    renderPanel();
    expect((await screen.findByTestId("current-streak")).textContent).toBe("6 ngày");
    expect(screen.getByText("Dài nhất: 14 ngày")).toBeTruthy();
    expect(screen.queryByTestId("freeze-count")).toBeNull();
    expect(screen.queryByRole("button", { name: /Mua thêm/ })).toBeNull();
    expect(screen.queryByText(/Thẻ bảo vệ chuỗi/)).toBeNull();
  });

  it("lỗi tải lần đầu: báo lỗi và cho thử lại", async () => {
    svc.getMine.mockReset().mockRejectedValue(new Error("boom"));
    renderPanel();
    expect((await screen.findByRole("alert")).textContent).toContain("Không tải được chuỗi ngày học");
  });
});
