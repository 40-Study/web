/**
 * Đăng nhập 1 vai trò xong phải nạp lại các truy vấn hồ sơ: phiên cũ hết hạn không xoá cache react-query, nên
 * /auth/me và hồ sơ công khai có thể còn là bản của tài khoản trước (cache 5 phút).
 */
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
const bootstrap = vi.hoisted(() => vi.fn().mockResolvedValue("authenticated"));
vi.mock("@/components/providers/auth-session", () => ({ bootstrapAuthSession: bootstrap }));

import { useLogin } from "./use-auth";
import { mockApi, resetMockApi } from "@/test/mock-api";

const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  resetMockApi();
  bootstrap.mockClear();
});

describe("useLogin — nạp lại hồ sơ", () => {
  it("đăng nhập 1 vai trò: bootstrap phiên rồi làm mới mọi truy vấn auth (me, hồ sơ công khai...)", async () => {
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    mockApi.post.mockResolvedValue({
      data: {
        data: {
          completed: true,
          access_token: "t",
          user: { id: "u1", email: "a@b.co", username: "a", full_name: "A", is_active: true, created_at: "2026-01-01T00:00:00Z" },
          active_role: { id: "r1", type: "system", role_name: "STUDENT" },
        },
      },
    });
    const { result } = renderHook(() => useLogin(), { wrapper });
    act(() => result.current.mutate({ email: "a@b.co", password: "x" } as never));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(bootstrap).toHaveBeenCalledWith(true);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["auth"] });
  });
});
