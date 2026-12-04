/**
 * GD0 W0a: khu /org vào theo QUYỀN tổ chức (GET /auth/me/permissions), không theo tên vai ORG_OWNER. Chủ, quản trị,
 * giáo vụ, kế toán vào được và thấy menu theo quyền; học viên, giảng viên không vào; đang tải hoặc lỗi thì đóng.
 */

import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ path: "/org", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import OrgLayout from "./layout";
import { useAuthStore } from "@/stores/auth.store";
import { ORG_PERMISSIONS } from "@/lib/org-permissions";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const ACADEMIC = [
  "ORG_DASHBOARD_VIEW", "ORG_CATEGORIES_MANAGE", "COURSES_APPROVE_OWN_ORG", "ORG_COURSES_VIEW", "ORG_COURSES_MANAGE",
  "ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE", "ORG_ASSIGNMENTS_MANAGE", "ORG_SCHEDULE_MANAGE", "ORG_BRANCHES_MANAGE",
  "ORG_STUDENTS_VIEW", "ORG_STUDENTS_MANAGE", "TRACKING_VIEW_ORG_STUDENTS", "ORG_STUDENT_ALERTS_MANAGE",
  "ORG_LEAVE_APPROVE", "ORG_TIMESHEETS_VIEW", "ORG_STAFF_VIEW",
];
const ACCOUNTANT = [
  "ORG_DASHBOARD_VIEW", "ORG_FINANCE_VIEW", "ORG_PLATFORM_FEE_MANAGE", "REPORTS_VIEW_ORG", "ORG_STAFF_VIEW",
  "ORG_CONTRACTS_VIEW", "ORG_TIMESHEETS_VIEW",
];
// Chủ tổ chức trước khi backend backfill (chỉ 7 quyền cũ) vẫn phải vào được và thấy đủ menu.
const LEGACY_OWNER = ["ORG_MEMBERS_MANAGE", "ORG_ROLES_MANAGE", "COURSES_APPROVE_OWN_ORG", "COURSES_DELETE_ORG"];

function mockPermissions(result: string[] | "pending" | "error") {
  mockApi.get.mockImplementation(async (url: string) => {
    if (url === "/auth/me/permissions") {
      if (result === "pending") return new Promise(() => {});
      if (result === "error") throw new Error("network down");
      // Server trả cả quyền hệ thống: phải bị lọc, không được coi là quyền tổ chức.
      return envelope({ permissions: ["COURSES_CREATE", ...result] });
    }
    if (url === "/auth/my-roles") return envelope({ roles: [] });
    if (url === "/platform-fee/my") return envelope({ owner_type: "ORG", owner_id: "org-1", enforced: false, subscription: null });
    throw new Error(`GET không mong đợi trong test: ${url}`);
  });
}

function login(role: string, org: boolean) {
  useAuthStore.getState().setSessionStatus("authenticated");
  useAuthStore.getState().setActiveRole(role);
  useAuthStore.getState().setActiveOrg(org ? { id: "org-1", name: "Trung tâm ABC" } : null);
}

function renderLayout() {
  return renderWithProviders(
    <OrgLayout>
      <div>NOI DUNG TO CHUC</div>
    </OrgLayout>
  );
}

function menuLabels() {
  const nav = screen.getAllByRole("navigation", { name: "Menu tổ chức" })[0];
  return within(nav).getAllByRole("link").map((a) => a.textContent);
}

beforeEach(() => {
  useAuthStore.getState().reset();
  resetMockApi();
  nav.path = "/org";
  nav.replace.mockClear();
});

describe("(org)/layout — vào khu theo quyền tổ chức", () => {
  it.each([
    ["ORG_OWNER", [...ORG_PERMISSIONS]],
    ["ORG_OWNER", LEGACY_OWNER],
    ["ORG_ADMIN", [...ORG_PERMISSIONS]],
    ["ORG_ACADEMIC", ACADEMIC],
    ["ORG_ACCOUNTANT", ACCOUNTANT],
  ])("%s có quyền tổ chức: vào được", async (role, perms) => {
    login(role, true);
    mockPermissions(perms);
    renderLayout();
    expect(await screen.findByText("NOI DUNG TO CHUC")).toBeTruthy();
    expect(mockApi.get).toHaveBeenCalledWith("/auth/me/permissions");
  });

  it("chủ tổ chức thấy mọi mục đã mở, kể cả khi backend chưa backfill quyền mới", async () => {
    login("ORG_OWNER", true);
    mockPermissions(LEGACY_OWNER);
    renderLayout();
    await screen.findByText("NOI DUNG TO CHUC");
    expect(menuLabels()).toEqual(["Tổng quan", "Lớp học", "Thành viên", "Phí sàn"]);
  });

  it("giáo vụ: menu theo quyền (không Thành viên, không Phí sàn), có tiêu đề nhóm", async () => {
    login("ORG_ACADEMIC", true);
    mockPermissions(ACADEMIC);
    renderLayout();
    await screen.findByText("NOI DUNG TO CHUC");
    expect(menuLabels()).toEqual(["Tổng quan", "Lớp học"]);
    expect(screen.getByText("Đào tạo")).toBeTruthy();
  });

  it("kế toán: chỉ Tổng quan và Phí sàn", async () => {
    login("ORG_ACCOUNTANT", true);
    mockPermissions(ACCOUNTANT);
    renderLayout();
    await screen.findByText("NOI DUNG TO CHUC");
    expect(menuLabels()).toEqual(["Tổng quan", "Phí sàn"]);
  });

  it("gõ thẳng URL mục không có quyền: báo không có quyền, không dựng trang", async () => {
    nav.path = "/org/members";
    login("ORG_ACCOUNTANT", true);
    mockPermissions(ACCOUNTANT);
    renderLayout();
    expect(await screen.findByText("Bạn không có quyền xem mục này")).toBeTruthy();
    expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
  });

  it.each([
    ["STUDENT", false],
    ["TEACHER", false],
  ])("%s (không chọn tổ chức): không vào, không gọi quyền", async (role, org) => {
    login(role, org);
    mockPermissions([]);
    renderLayout();
    expect(await screen.findByText(/chưa có vai quản lý ở tổ chức nào/)).toBeTruthy();
    expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
    expect(mockApi.get).not.toHaveBeenCalledWith("/auth/me/permissions");
  });

  it("giảng viên của tổ chức (ORG_TEACHER, không quyền tổ chức): không vào", async () => {
    login("ORG_TEACHER", true);
    mockPermissions([]);
    renderLayout();
    expect(await screen.findByText(/chưa có vai quản lý ở tổ chức nào/)).toBeTruthy();
    expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
  });

  it("đang tải quyền: không hiện nội dung", async () => {
    login("ORG_OWNER", true);
    mockPermissions("pending");
    renderLayout();
    expect(await screen.findByText("Đang kiểm tra quyền…")).toBeTruthy();
    expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
  });

  it("lỗi tải quyền: đóng, báo lỗi và cho thử lại", async () => {
    login("ORG_OWNER", true);
    mockPermissions("error");
    renderLayout();
    expect(await screen.findByText(/Chưa kiểm tra được quyền/, undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
    expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
  });

  it("vai có tổ chức nhưng không có quyền nào: không vào", async () => {
    login("ORG_ADMIN", true);
    mockPermissions([]);
    renderLayout();
    await waitFor(() => expect(screen.getByText(/chưa có vai quản lý ở tổ chức nào/)).toBeTruthy());
    expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
  });
});
