/**
 * Q8-PG-02: 409 ERR_USERNAME_EXISTS đã hiện dưới ô Username của form hồ sơ, nên `useUpdateProfile` KHÔNG bắn thêm toast
 * cho mã này (một lỗi, một chỗ). Lỗi khác vẫn có toast với câu tiếng Việt.
 */
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { useUpdateProfile } from "./use-auth";
import { ApiError } from "@/lib/errors";
import { mockApi, resetMockApi } from "@/test/mock-api";
import { createTestQueryClient } from "@/test/utils";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  resetMockApi();
  toast.error.mockReset();
});

describe("useUpdateProfile — lỗi", () => {
  it("ERR_USERNAME_EXISTS: không toast (form hiện lỗi dưới ô Username)", async () => {
    mockApi.put.mockRejectedValue(new ApiError(409, "ERR_USERNAME_EXISTS", "username already exists"));
    const { result } = renderHook(() => useUpdateProfile(), { wrapper });
    result.current.mutate({ username: "admin" });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("lỗi khác vẫn toast câu tiếng Việt", async () => {
    mockApi.put.mockRejectedValue(new ApiError(403, "ERR_FORBIDDEN", "forbidden"));
    const { result } = renderHook(() => useUpdateProfile(), { wrapper });
    result.current.mutate({ username: "abc" });
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error.mock.calls[0][0]).toMatch(/quyền/);
  });
});

describe("useUpdateProfile — đồng bộ sau khi lưu", () => {
  it("ghi tên / ảnh mới vào auth store và nạp lại hồ sơ công khai đang cache", async () => {
    const { useAuthStore } = await import("@/stores/auth.store");
    useAuthStore.setState({ user: { id: "u1", email: "a@x.vn", name: "Tên cũ", avatar: undefined } });
    mockApi.put.mockResolvedValue({
      data: {
        data: { id: "u1", username: "a", email: "a@x.vn", full_name: "Tên mới", avatar_url: "https://cdn/x.png", is_active: true, created_at: "2026-01-01T00:00:00Z" },
      },
    });
    const client = createTestQueryClient();
    client.setQueryData(["auth", "public-profile", "u1"], { user_id: "u1" });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useUpdateProfile(), {
      wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    result.current.mutate({ full_name: "Tên mới" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(useAuthStore.getState().user).toEqual({ id: "u1", email: "a@x.vn", name: "Tên mới", avatar: "https://cdn/x.png" });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["auth", "public-profile"] });
  });
});
