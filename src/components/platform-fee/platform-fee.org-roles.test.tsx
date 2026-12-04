/**
 * GD0 W0a: backend khoá cả 4 vai làm việc của tổ chức khi trung tâm hết hạn phí sàn, nên cả 4 thấy banner. Nút thanh toán
 * chỉ cho chủ tổ chức và vai giữ ORG_PLATFORM_FEE_MANAGE; vai khác chỉ được báo liên hệ.
 */
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { useAuthStore } from "@/stores/auth.store";
import { PlatformFeeLockGuard } from "./platform-fee-lock-guard";
import { PlatformFeePage } from "./platform-fee-page";
import type { PlatformFeeMy } from "@/services/platform-fee.service";

const nav = vi.hoisted(() => ({ path: "/org/classes", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
}));

const state = vi.hoisted(() => ({ perms: [] as string[], getMy: vi.fn(), getPerms: vi.fn(), listInvoices: vi.fn() }));
vi.mock("@/services/platform-fee.service", async (orig) => {
  const actual = await orig<typeof import("@/services/platform-fee.service")>();
  return {
    ...actual,
    platformFeeService: { ...actual.platformFeeService, getMy: state.getMy, listMyInvoices: state.listInvoices },
  };
});
vi.mock("@/services/auth.service", async (orig) => {
  const actual = await orig<typeof import("@/services/auth.service")>();
  return { ...actual, authService: { ...actual.authService, getMyPermissions: state.getPerms } };
});
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

function orgSub(locked: boolean, daysLeft: number): PlatformFeeMy {
  return {
    owner_type: "ORG",
    owner_id: "org-1",
    enforced: true,
    subscription: {
      id: "s1",
      owner_type: "ORG",
      owner_id: "org-1",
      period: "MONTHLY",
      status: locked ? "LOCKED" : "ACTIVE",
      locked,
      paid_until: "2026-12-20T00:00:00Z",
      days_left: daysLeft,
    },
  };
}

const PENDING_INVOICE = {
  id: "inv-1",
  tier_name: "Cơ bản",
  period: "MONTHLY",
  amount: 500000,
  status: "PENDING",
  payment_code: "PF123",
  created_at: "2026-12-01T00:00:00Z",
  expires_at: "2026-12-10T00:00:00Z",
};

function login(role: string, perms: string[]) {
  state.perms = perms;
  useAuthStore.setState({
    isAuthenticated: true,
    sessionStatus: "authenticated",
    activeRole: role,
    activeOrg: { id: "org-1", name: "TT" },
    activeUnifiedRole: { id: `r-${role}`, type: "organization", role_name: role, organization_id: "org-1" } as never,
    user: { id: "u1", email: "u1@demo.com", name: "U1" },
  });
}

beforeEach(() => {
  nav.path = "/org/classes";
  nav.replace.mockReset();
  state.getMy.mockReset().mockImplementation(async () => orgSub(false, 10));
  state.getPerms.mockReset().mockImplementation(async () => state.perms);
  state.listInvoices.mockReset().mockResolvedValue({ items: [PENDING_INVOICE], total: 1, page: 1, page_size: 10 });
});

describe("PlatformFeeLockGuard — vai làm việc của tổ chức", () => {
  it.each(["ORG_OWNER", "ORG_ADMIN", "ORG_ACADEMIC", "ORG_ACCOUNTANT"])("%s thấy banner nhắc hạn", async (role) => {
    login(role, []);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    expect((await screen.findByRole("status")).textContent).toContain("còn 10 ngày");
    expect(state.getMy).toHaveBeenCalled();
  });

  it("ORG_TEACHER (giảng viên của tổ chức) không chịu phí sàn tổ chức: không gọi, không banner", async () => {
    login("ORG_TEACHER", []);
    const { container } = renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    await waitFor(() => expect(container.innerHTML).toBe(""));
    expect(state.getMy).not.toHaveBeenCalled();
  });

  it("chủ tổ chức: có nút Gia hạn, không cần hỏi quyền", async () => {
    login("ORG_OWNER", []);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    expect(await screen.findByRole("link", { name: "Gia hạn" })).toBeTruthy();
    expect(state.getPerms).not.toHaveBeenCalled();
  });

  it("kế toán có ORG_PLATFORM_FEE_MANAGE: có nút Gia hạn", async () => {
    login("ORG_ACCOUNTANT", ["ORG_FINANCE_VIEW", "ORG_PLATFORM_FEE_MANAGE"]);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    expect(await screen.findByRole("link", { name: "Gia hạn" })).toBeTruthy();
  });

  it("giáo vụ (không quyền phí sàn) khi đã khoá: banner đỏ báo liên hệ, không nút thanh toán, không bị chuyển trang", async () => {
    state.getMy.mockImplementation(async () => orgSub(true, 0));
    login("ORG_ACADEMIC", ["ORG_CLASSES_VIEW"]);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    const alert = await screen.findByRole("alert");
    await waitFor(() => expect(state.getPerms).toHaveBeenCalled());
    expect(alert.textContent).toMatch(/liên hệ chủ trung tâm/);
    expect(screen.queryByRole("link", { name: "Thanh toán ngay" })).toBeNull();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("chủ tổ chức khi đã khoá: vẫn chuyển về trang Phí sàn như cũ", async () => {
    state.getMy.mockImplementation(async () => orgSub(true, 0));
    login("ORG_OWNER", []);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    expect(await screen.findByRole("link", { name: "Thanh toán ngay" })).toBeTruthy();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/org/platform-fee"));
  });
});

describe("PlatformFeeLockGuard — chờ quyền tổ chức", () => {
  it("quyền còn đang tải: chưa vẽ banner, chưa chuyển trang", async () => {
    state.getMy.mockImplementation(async () => orgSub(true, 0));
    state.getPerms.mockImplementation(() => new Promise(() => {}));
    login("ORG_ACCOUNTANT", []);
    const { container } = renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    await waitFor(() => expect(state.getMy).toHaveBeenCalled());
    await waitFor(() => expect(state.getPerms).toHaveBeenCalled());
    expect(container.innerHTML).toBe("");
    expect(nav.replace).not.toHaveBeenCalled();
  });
});

describe("Trang Phí sàn — vai chỉ xem", () => {
  it("ORG_FINANCE_VIEW không có quyền thanh toán: xem lịch sử hoá đơn, không có nút Thanh toán hay chọn kỳ", async () => {
    login("ORG_ADMIN", ["ORG_FINANCE_VIEW"]);
    renderWithQuery(<PlatformFeePage />);
    expect(await screen.findByText(/Mã PF123/)).toBeTruthy();
    expect(screen.getByText(/Bạn chỉ xem được hạn phí sàn/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thanh toán" })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("không có quyền tài chính: không hiện lịch sử hoá đơn", async () => {
    login("ORG_ACADEMIC", ["ORG_CLASSES_VIEW"]);
    renderWithQuery(<PlatformFeePage />);
    expect(await screen.findByText(/Bạn chỉ xem được hạn phí sàn/)).toBeTruthy();
    await waitFor(() => expect(state.getPerms).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(state.listInvoices).not.toHaveBeenCalled();
  });

  it("có ORG_PLATFORM_FEE_MANAGE: có nút Thanh toán trên hoá đơn chờ", async () => {
    login("ORG_ACCOUNTANT", ["ORG_PLATFORM_FEE_MANAGE"]);
    renderWithQuery(<PlatformFeePage />);
    expect(await screen.findByRole("button", { name: "Thanh toán" })).toBeTruthy();
  });
});

