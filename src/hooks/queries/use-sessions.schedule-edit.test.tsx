/** Sửa/tạo/xoá lịch tuần đổi các buổi của lớp ở backend: web phải làm mới buổi, thời khoá biểu và lịch tổng. */

import { act, renderHook } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

import { toast } from "sonner";
import { ApiError } from "@/lib/errors";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { createTestQueryClient } from "@/test/utils";
import { sessionKeys, useCreateSchedule, useDeleteSchedule, useUpdateSchedule } from "./use-sessions";

function setup() {
  resetMockApi();
  const client = createTestQueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { invalidate, wrapper };
}

function invalidatedKeys(invalidate: { mock: { calls: unknown[][] } }) {
  return invalidate.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey);
}

function expectRefreshed(invalidate: { mock: { calls: unknown[][] } }) {
  const keys = invalidatedKeys(invalidate);
  expect(keys).toContainEqual(sessionKeys.schedules("c1"));
  expect(keys).toContainEqual(sessionKeys.sessions("c1"));
  expect(keys).toContainEqual(sessionKeys.timetable("c1"));
  expect(keys).toContainEqual(sessionKeys.myTimetable());
  expect(keys).toContainEqual(["class-schedules"]);
}

describe("schedule mutations refresh dependent queries", () => {
  it("tạo lịch", async () => {
    const { invalidate, wrapper } = setup();
    mockApi.post.mockResolvedValue(envelope({ id: "s1", warnings: [] }));
    const { result } = renderHook(() => useCreateSchedule("c1"), { wrapper });
    await act(() => result.current.mutateAsync({ day_of_week: 1, start_time: "08:00", end_time: "09:00", effective_from: "2026-12-14" }));
    expectRefreshed(invalidate);
  });

  it("sửa lịch", async () => {
    const { invalidate, wrapper } = setup();
    mockApi.put.mockResolvedValue(envelope({ id: "s1", warnings: [] }));
    const { result } = renderHook(() => useUpdateSchedule("c1"), { wrapper });
    await act(() => result.current.mutateAsync({ scheduleId: "s1", data: { start_time: "10:00" } }));
    expectRefreshed(invalidate);
  });

  it("xoá lịch", async () => {
    const { invalidate, wrapper } = setup();
    mockApi.delete.mockResolvedValue(envelope({}));
    const { result } = renderHook(() => useDeleteSchedule("c1"), { wrapper });
    await act(() => result.current.mutateAsync("s1"));
    expectRefreshed(invalidate);
  });

  it("sửa lịch bị 409 xung đột: toast hiện đúng câu của backend và không làm mới", async () => {
    const { invalidate, wrapper } = setup();
    const message = "Không thể đổi lịch vì các buổi ngày 16/12/2026 sẽ trùng giờ. Chưa có buổi nào bị thay đổi.";
    const err = new ApiError(409, "SCHEDULE_CHANGE_CONFLICT", "conflict");
    err.serverMessage = message;
    mockApi.put.mockRejectedValue(err);
    const { result } = renderHook(() => useUpdateSchedule("c1"), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ scheduleId: "s1", data: { start_time: "10:00" } }).catch(() => undefined);
    });
    expect(toast.error).toHaveBeenCalledWith("Không thể cập nhật lịch học", { description: message });
    expect(invalidate).not.toHaveBeenCalled();
  });
});
