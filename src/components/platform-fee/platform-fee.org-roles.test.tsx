/**
 * GD0 W0a + B0e: phí sàn của tổ chức. Xem (/platform-fee/me, hoá đơn) khi giữ ORG_PLATFORM_FEE_MANAGE hoặc
 * ORG_FINANCE_VIEW; thanh toán khi giữ ORG_PLATFORM_FEE_MANAGE. Tổ chức quá hạn chỉ đọc: banner, KHÔNG chuyển trang;
 * thao tác ghi bị 403 PLATFORM_FEE_EXPIRED thì toast (kèm lối thanh toán nếu đóng được). Phí giảng viên vẫn khoá toàn phần.
 */
import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { useAuthStore } from "@/stores/auth.store";
import { PLATFORM_FEE_EXPIRED_EVENT } from "@/lib/auth-events";
import { ORG_FEE_READ_ONLY_MESSAGE, PlatformFeeLockGuard } from "./platform-fee-lock-guard";
import { PlatformFeePage } from "./platform-fee-page";
import type { PlatformFeeMy } from "@/services/platform-fee.service";

const nav = vi.hoisted(() => ({ path: "/org/classes", replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ replace: nav.replace, push: nav.push }),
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
const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError, success: vi.fn(), info: vi.fn() } }));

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
  nav.push.mockReset();
  toastError.mockReset();
  state.getMy.mockReset().mockImplementation(async () => orgSub(false, 10));
  state.getPerms.mockReset().mockImplementation(async () => state.perms);
  state.listInvoices.mockReset().mockResolvedValue({ items: [PENDING_INVOICE], total: 1, page: 1, page_size: 10 });
});

const FULL = ["ORG_MEMBERS_MANAGE", "ORG_FINANCE_VIEW", "ORG_PLATFORM_FEE_MANAGE"];
const ACADEMIC = ["ORG_CLASSES_VIEW", "ORG_STUDENTS_VIEW"];

const fireExpired = (ownerType: "ORG" | "TEACHER" | null) =>
  act(() => {
    window.dispatchEvent(new CustomEvent(PLATFORM_FEE_EXPIRED_EVENT, { detail: { ownerType, paidUntil: null } }));
  });

describe("PlatformFeeLockGuard — ai xem được phí tổ chức", () => {
  it.each([
    ["ORG_OWNER", FULL],
    ["ORG_ADMIN", FULL],
    ["ORG_ACCOUNTANT", ["ORG_FINANCE_VIEW", "ORG_PLATFORM_FEE_MANAGE"]],
    ["ORG_ADMIN", ["ORG_FINANCE_VIEW"]],
  ])("%s có quyền xem (%j): thấy banner nhắc hạn", async (role, perms) => {
    login(role, perms);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    expect((await screen.findByRole("status")).textContent).toContain("còn 10 ngày");
    expect(state.getMy).toHaveBeenCalled();
  });

  it("giáo vụ (không quyền phí sàn/tài chính): không gọi /platform-fee/me, không banner", async () => {
    login("ORG_ACADEMIC", ACADEMIC);
    const { container } = renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    await waitFor(() => expect(state.getPerms).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(state.getMy).not.toHaveBeenCalled();
    expect(container.innerHTML).toBe("");
  });

  it("ORG_TEACHER (giảng viên của tổ chức): không chịu phí tổ chức, không gọi, không banner", async () => {
    login("ORG_TEACHER", []);
    const { container } = renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    await waitFor(() => expect(container.innerHTML).toBe(""));
    expect(state.getMy).not.toHaveBeenCalled();
    expect(state.getPerms).not.toHaveBeenCalled();
  });

  it("chủ tổ chức cũng đi qua quyền: có ORG_PLATFORM_FEE_MANAGE thì có nút Gia hạn", async () => {
    login("ORG_OWNER", FULL);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    expect(await screen.findByRole("link", { name: "Gia hạn" })).toBeTruthy();
    expect(state.getPerms).toHaveBeenCalled();
  });

  it("chỉ ORG_FINANCE_VIEW: banner nhắc nhưng không nút Gia hạn", async () => {
    login("ORG_ADMIN", ["ORG_FINANCE_VIEW"]);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    expect((await screen.findByRole("status")).textContent).toMatch(/Chủ trung tâm hoặc kế toán sẽ gia hạn/);
    expect(screen.queryByRole("link", { name: "Gia hạn" })).toBeNull();
  });
});

describe("PlatformFeeLockGuard — tổ chức quá hạn: chỉ đọc", () => {
  beforeEach(() => state.getMy.mockImplementation(async () => orgSub(true, 0)));

  it("người đóng được phí: banner chỉ đọc kèm Thanh toán ngay, KHÔNG chuyển trang", async () => {
    login("ORG_ACCOUNTANT", ["ORG_FINANCE_VIEW", "ORG_PLATFORM_FEE_MANAGE"]);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    expect((await screen.findByRole("alert")).textContent).toContain(ORG_FEE_READ_ONLY_MESSAGE);
    expect(screen.getByRole("link", { name: "Thanh toán ngay" }).getAttribute("href")).toBe("/org/platform-fee");
    await new Promise((r) => setTimeout(r, 0));
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("chỉ xem: banner chỉ đọc báo liên hệ, không lối thanh toán, không chuyển trang", async () => {
    login("ORG_ADMIN", ["ORG_FINANCE_VIEW"]);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(ORG_FEE_READ_ONLY_MESSAGE);
    expect(alert.textContent).toMatch(/liên hệ chủ trung tâm/);
    expect(screen.queryByRole("link", { name: "Thanh toán ngay" })).toBeNull();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("thao tác ghi bị 403 (sự kiện ORG), người đóng được phí: toast kèm nút Thanh toán, không chuyển trang", async () => {
    login("ORG_ACCOUNTANT", ["ORG_FINANCE_VIEW", "ORG_PLATFORM_FEE_MANAGE"]);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    await screen.findByRole("alert");
    fireExpired("ORG");
    expect(toastError).toHaveBeenCalledWith(ORG_FEE_READ_ONLY_MESSAGE, expect.objectContaining({ action: expect.objectContaining({ label: "Thanh toán" }) }));
    const { action } = toastError.mock.calls[0][1] as { action: { onClick: () => void } };
    action.onClick();
    expect(nav.push).toHaveBeenCalledWith("/org/platform-fee");
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("thao tác ghi bị 403, giáo vụ (không quyền phí): toast báo liên hệ, không nút, không chuyển trang", async () => {
    login("ORG_ACADEMIC", ACADEMIC);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    await waitFor(() => expect(state.getPerms).toHaveBeenCalled());
    fireExpired("ORG");
    expect(toastError).toHaveBeenCalledWith(
      ORG_FEE_READ_ONLY_MESSAGE,
      expect.objectContaining({ action: undefined, description: expect.stringMatching(/liên hệ/) })
    );
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("quyền còn đang tải: chưa vẽ banner, không chuyển trang", async () => {
    state.getPerms.mockImplementation(() => new Promise(() => {}));
    login("ORG_ACCOUNTANT", []);
    const { container } = renderWithQuery(<PlatformFeeLockGuard feeHref="/org/platform-fee" />);
    await waitFor(() => expect(state.getPerms).toHaveBeenCalled());
    expect(container.innerHTML).toBe("");
    expect(state.getMy).not.toHaveBeenCalled();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});

describe("PlatformFeeLockGuard — phí giảng viên vẫn khoá toàn phần", () => {
  beforeEach(() => {
    useAuthStore.setState({
      isAuthenticated: true,
      sessionStatus: "authenticated",
      activeRole: "TEACHER",
      activeOrg: null,
      activeUnifiedRole: { id: "r-t", type: "system", role_name: "TEACHER", organization_id: null } as never,
      user: { id: "u1", email: "u1@demo.com", name: "U1" },
    });
  });

  it("đã khoá: chuyển về trang Phí sàn", async () => {
    state.getMy.mockImplementation(async () => ({ ...orgSub(true, 0), owner_type: "TEACHER" }));
    renderWithQuery(<PlatformFeeLockGuard feeHref="/teacher/platform-fee" />);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/teacher/platform-fee"));
  });

  it("sự kiện 403 TEACHER: chuyển về trang Phí sàn, không toast chỉ-đọc", async () => {
    renderWithQuery(<PlatformFeeLockGuard feeHref="/teacher/platform-fee" />);
    fireExpired("TEACHER");
    expect(nav.replace).toHaveBeenCalledWith("/teacher/platform-fee");
    expect(toastError).not.toHaveBeenCalled();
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

  it("không có quyền tài chính (giáo vụ): không gọi /platform-fee/me hay hoá đơn", async () => {
    login("ORG_ACADEMIC", ["ORG_CLASSES_VIEW"]);
    renderWithQuery(<PlatformFeePage />);
    await waitFor(() => expect(state.getPerms).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(state.getMy).not.toHaveBeenCalled();
    expect(state.listInvoices).not.toHaveBeenCalled();
  });

  it("có ORG_PLATFORM_FEE_MANAGE: có nút Thanh toán trên hoá đơn chờ", async () => {
    login("ORG_ACCOUNTANT", ["ORG_PLATFORM_FEE_MANAGE"]);
    renderWithQuery(<PlatformFeePage />);
    expect(await screen.findByRole("button", { name: "Thanh toán" })).toBeTruthy();
  });
});

