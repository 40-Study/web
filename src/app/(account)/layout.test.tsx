/**
 * GD0 W0d: khu (account) cho mọi vai đã đăng nhập. Mất phiên khi mở liên kết trong email thì về /login kèm ĐẦY ĐỦ đường
 * quay lại, giữ cả `?org=` để đăng nhập xong vào đúng yêu cầu.
 */
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: nav.replace,
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/ownership-transfer/accept",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/hooks/queries/use-auth", () => ({
  useLogout: () => ({ mutate: vi.fn(), isPending: false }),
}));

import AccountLayout from "./layout";
import { useAuthStore } from "@/stores/auth.store";

const ORG = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  nav.replace.mockReset();
  window.history.pushState({}, "", `/ownership-transfer/accept?org=${ORG}`);
});
afterEach(() => window.history.pushState({}, "", "/"));

describe("(account)/layout", () => {
  it("mất phiên: về /login?redirect= giữ cả ?org", () => {
    useAuthStore.setState({
      sessionStatus: "anonymous",
      isAuthenticated: false,
      sessionEndedByUser: false,
      activeRole: null,
    });
    render(
      <AccountLayout>
        <p>nội dung</p>
      </AccountLayout>
    );
    expect(nav.replace).toHaveBeenCalledWith(
      `/login?redirect=${encodeURIComponent(`/ownership-transfer/accept?org=${ORG}`)}`
    );
    expect(screen.queryByText("nội dung")).toBeNull();
  });

  it("đã đăng nhập bằng vai bất kỳ (vd Giảng viên): vào được", () => {
    useAuthStore.setState({
      sessionStatus: "authenticated",
      isAuthenticated: true,
      activeRole: "TEACHER",
      user: { id: "u", name: "Lan" } as never,
      roles: [],
    });
    render(
      <AccountLayout>
        <p>nội dung</p>
      </AccountLayout>
    );
    expect(screen.getByText("nội dung")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Về trang chủ" }).getAttribute("href")).toBe(
      "/teacher/schedule"
    );
  });
});
