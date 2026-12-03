/** Toast khi bắt đầu buổi live thất bại nói đúng lý do (reason của 503), không phải câu chung "chưa sẵn sàng". */

import { act, renderHook } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: toastError } }));
vi.mock("@/services/live-session.service", async (orig) => ({
  ...(await orig<typeof import("@/services/live-session.service")>()),
  liveSessionService: { start: vi.fn() },
}));

import { ApiError } from "@/lib/errors";
import { liveSessionService } from "@/services/live-session.service";
import { createTestQueryClient } from "@/test/utils";
import { useStartLiveSession } from "./use-live-sessions";

describe("useStartLiveSession", () => {
  it("503 LIVEKIT_NOT_CONFIGURED: toast nói chưa cấu hình LiveKit", async () => {
    vi.mocked(liveSessionService.start).mockRejectedValue(
      new ApiError(503, "ERR_LIVE_UNAVAILABLE", "Dịch vụ học trực tuyến hiện chưa sẵn sàng.", undefined, { reason: "LIVEKIT_NOT_CONFIGURED" }),
    );
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useStartLiveSession(), { wrapper });
    await act(() => result.current.mutateAsync("live-1").catch(() => undefined));
    expect(toastError).toHaveBeenCalledWith("Không thể bắt đầu buổi học trực tiếp", {
      description: expect.stringContaining("chưa cấu hình máy chủ phòng học (LiveKit)"),
    });
  });
});
