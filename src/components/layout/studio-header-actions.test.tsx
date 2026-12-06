/** Hành động bên phải thanh trên của AI Studio: Dạy ngay, chuông, menu "…" và phím tắt Ctrl+K. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: () => ({
    isAuthenticated: true,
    user: { id: "t1", name: "Cô Lan", email: "lan@demo.com" },
    activeRole: "TEACHER",
    activeUnifiedRole: null,
    roles: [],
  }),
}));
vi.mock("@/hooks/queries/use-auth", () => ({
  useLogout: () => ({ mutate: vi.fn(), isPending: false }),
  useSwitchRole: () => ({ mutate: vi.fn(), isPending: false }),
  useMyRoles: () => ({ data: undefined }),
}));
vi.mock("@/hooks/queries/use-notifications", () => ({
  useNotifications: () => ({ data: undefined }),
  useUnreadCount: () => ({ data: { unread_count: 17 } }),
  useMarkNotificationRead: () => ({ mutate: vi.fn() }),
  useMarkAllNotificationsRead: () => ({ mutate: vi.fn(), isPending: false }),
}));
const socket = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-notification-socket", () => ({ useNotificationSocket: socket }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/teacher/ai" }));
vi.mock("@/components/teacher/start-class-now-button", () => ({
  StartClassNowButton: () => <button type="button">Dạy ngay</button>,
}));
vi.mock("@/components/layout/global-search", () => ({
  GlobalSearch: ({ defaultOpen }: { defaultOpen?: boolean }) => <div data-testid="global-search" data-open={String(!!defaultOpen)} />,
}));
vi.mock("@/components/layout/category-menu", () => ({ CategoryMenu: () => null }));
vi.mock("@/components/layout/header-quick-links", () => ({ HeaderQuickLinks: () => null }));

import { StudioHeaderActions } from "./studio-header-actions";

describe("StudioHeaderActions", () => {
  afterEach(cleanup);

  it("có Dạy ngay, chuông kèm số chưa đọc và nút menu '…'; mở kết nối thông báo thay cho Header", () => {
    render(<StudioHeaderActions />);
    expect(screen.getByRole("button", { name: "Dạy ngay" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thông báo (17 chưa đọc)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thêm" })).toBeTruthy();
    expect(socket).toHaveBeenCalled();
  });

  it("menu '…' gom phần còn lại của Header: tìm khoá học, danh mục, khoá học giảng dạy, tài khoản và đăng xuất", async () => {
    render(<StudioHeaderActions />);
    await userEvent.click(screen.getByRole("button", { name: "Thêm" }));
    expect(screen.getByRole("button", { name: /Tìm khoá học/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Danh mục khoá học" }).getAttribute("href")).toBe("/courses");
    expect(screen.getByRole("link", { name: "Khoá học giảng dạy" }).getAttribute("href")).toBe("/teacher/courses");
    expect(screen.getByText("lan@demo.com")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Hồ sơ giảng viên" }).getAttribute("href")).toBe("/profile/t1");
    expect(screen.getByRole("button", { name: /Đăng xuất/ })).toBeTruthy();
  });

  it("hàng Tìm khoá học đóng menu và mở hộp thoại tìm kiếm", async () => {
    render(<StudioHeaderActions />);
    await userEvent.click(screen.getByRole("button", { name: "Thêm" }));
    await userEvent.click(screen.getByRole("button", { name: /Tìm khoá học/ }));
    expect(screen.getByRole("dialog", { name: "Tìm khoá học" })).toBeTruthy();
    expect(screen.getByTestId("global-search").getAttribute("data-open")).toBe("true");
    expect(screen.queryByRole("link", { name: "Danh mục khoá học" })).toBeNull();
  });

  it("Ctrl+K và Cmd+K mở hộp thoại tìm kiếm ở bất kỳ đâu trên trang", () => {
    const view = render(<StudioHeaderActions />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    expect(screen.getByRole("dialog", { name: "Tìm khoá học" })).toBeTruthy();
    view.unmount();
    render(<StudioHeaderActions />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(document, { key: "K", metaKey: true });
    expect(screen.getByRole("dialog", { name: "Tìm khoá học" })).toBeTruthy();
  });
});
