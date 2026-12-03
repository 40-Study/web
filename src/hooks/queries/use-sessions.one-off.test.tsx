/** "Thêm buổi học lẻ / buổi bù" tạo buổi học thật của lớp (POST /classes/:classId/sessions), không phải phiên live trần. */

import { act, renderHook } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { createTestQueryClient } from "@/test/utils";
import { useCreateOneOffClassSession } from "./use-sessions";

describe("useCreateOneOffClassSession", () => {
  it("gửi tới đúng lớp đã chọn và làm mới thời khoá biểu", async () => {
    resetMockApi();
    mockApi.post.mockResolvedValue(envelope({ id: "cs-1", class_id: "c1", status: "scheduled" }));
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useCreateOneOffClassSession(), { wrapper });

    const data = { date: "2026-12-03", start_time: "12:40", end_time: "12:50", topic: "test 2" };
    await act(() => result.current.mutateAsync({ classId: "c1", data }));

    expect(mockApi.post).toHaveBeenCalledWith("/classes/c1/sessions", data);
    expect(mockApi.post).not.toHaveBeenCalledWith("/livestream", expect.anything());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["class-schedules"] });
  });
});
