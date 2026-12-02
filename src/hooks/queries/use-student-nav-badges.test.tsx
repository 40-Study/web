/**
 * Badge điều hướng học viên: đếm bài cần làm như trang Bài tập; chấm live chịu được `data: null` của backend.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ list: vi.fn(), assignments: vi.fn() }));
vi.mock("@/services/live-session.service", () => ({ liveSessionService: { list: api.list } }));
vi.mock("@/lib/fetch-my-assignments", () => ({ fetchMyAssignments: api.assignments }));

import { useDueAssignmentCount, useHasLiveSessionNow } from "./use-student-nav-badges";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const HOUR = 3_600_000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();

describe("useHasLiveSessionNow", () => {
  beforeEach(() => api.list.mockReset());

  it("backend trả sessions null (không có buổi live): false, không lỗi", async () => {
    api.list.mockResolvedValue({ sessions: null, total: 0 });
    const { result } = renderHook(() => useHasLiveSessionNow(true), { wrapper });
    await waitFor(() => expect(api.list).toHaveBeenCalledWith({ status: "live", page_size: 1 }));
    expect(result.current).toBe(false);
  });

  it("có buổi live: true; tắt thì không gọi API", async () => {
    api.list.mockResolvedValue({ sessions: [{ id: "s1" }], total: 1 });
    const { result } = renderHook(() => useHasLiveSessionNow(true), { wrapper });
    await waitFor(() => expect(result.current).toBe(true));
    api.list.mockClear();
    renderHook(() => useHasLiveSessionNow(false), { wrapper });
    expect(api.list).not.toHaveBeenCalled();
  });
});

describe("useDueAssignmentCount", () => {
  it("đếm bài đang mở chưa nộp; bỏ bài đã nộp, chưa mở, đã đóng", async () => {
    api.assignments.mockResolvedValue([
      { id: "a", is_published: true, start_time: iso(-HOUR), end_time: iso(HOUR) },
      { id: "b", is_published: true, start_time: iso(-HOUR), end_time: iso(HOUR), my_submission: { id: "x" } },
      { id: "c", is_published: true, start_time: iso(HOUR), end_time: iso(2 * HOUR) },
      { id: "d", is_published: true, start_time: iso(-3 * HOUR), end_time: iso(-2 * HOUR) },
    ]);
    const { result } = renderHook(() => useDueAssignmentCount(true), { wrapper });
    await waitFor(() => expect(result.current).toBe(1));
  });
});
