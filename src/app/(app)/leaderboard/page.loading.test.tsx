/**
 * Giải của mình suy từ XP tích luỹ (/leaderboard/me?period_type=all_time). Trong lúc chờ không hiện giải mặc định
 * với 0 XP rồi nhảy sang giải thật: banner giải và tiến độ giải đấu hiện khung chờ.
 */
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import LeaderboardPage from "./page";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import { useAuthStore } from "@/stores/auth.store";

let releaseAllTime: () => void;

beforeEach(() => {
  resetMockApi();
  useAuthStore.setState({ isAuthenticated: true, sessionStatus: "authenticated" });
  const gate = new Promise<void>((resolve) => {
    releaseAllTime = resolve;
  });
  mockApi.get.mockImplementation(async (url: string, config?: { params?: { period_type?: string } }) => {
    if (url === "/leaderboard/classes") return envelope([]);
    if (url === "/leaderboard/me") {
      if (config?.params?.period_type === "all_time") await gate;
      return envelope({ period_type: config?.params?.period_type ?? "weekly", period: "p", entry: null });
    }
    return envelope({ period_type: "weekly", period: "p", total: 0, entries: [] });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.getState().clearServerSession();
});

describe("/leaderboard — giải đấu đang tải", () => {
  it("chưa có XP tích luỹ: khung chờ thay banner giải và tiến độ; có rồi thì hiện giải thật", async () => {
    renderWithProviders(<LeaderboardPage />);
    expect(screen.getByText("Đang tải giải đấu…")).toBeTruthy();
    expect(screen.getByText("Đang tải tiến độ…")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /^Giải / })).toBeNull();

    releaseAllTime();
    await waitFor(() => expect(screen.queryByText("Đang tải giải đấu…")).toBeNull());
    expect(screen.queryByText("Đang tải tiến độ…")).toBeNull();
    expect(screen.getByRole("heading", { name: /^Giải / })).toBeTruthy();
  });
});
