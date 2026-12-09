/**
 * GD0 W0a: khu /org vào theo QUYỀN tổ chức (GET /auth/me/permissions), không theo tên vai ORG_OWNER. Chủ, quản trị,
 * giáo vụ, kế toán vào được và thấy menu theo quyền; học viên, giảng viên không vào; đang tải hoặc lỗi thì đóng.
 */

import { act, screen, within } from "@testing-library/react";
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
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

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

/** Đăng nhập với vai đang dùng: `org` = org role của Trung tâm ABC, ngược lại system role không gắn tổ chức. */
function login(role: string, org: boolean, type: "system" | "organization" = org ? "organization" : "system") {
  useAuthStore.getState().setSessionStatus("authenticated");
  useAuthStore.getState().setActiveRole(role);
  useAuthStore.getState().setActiveOrg(org ? { id: "org-1", name: "Trung tâm ABC" } : null);
  useAuthStore.getState().setActiveUnifiedRole({
    id: `r-${role}`,
    type,
    role_name: role,
    organization_id: org ? "org-1" : null,
    organization_name: org ? "Trung tâm ABC" : null,
  } as never);
}

function renderLayout(queryClient = createTestQueryClient()) {
  return renderWithProviders(
    <OrgLayout>
      <div>NOI DUNG TO CHUC</div>
    </OrgLayout>,
    { queryClient }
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
    expect(menuLabels()).toEqual([
      "Tổng quan", "Lớp học", "Lịch tổng", "Chi nhánh & phòng", "Thành viên", "Đơn nghỉ GV", "Bảng công", "Phí sàn", "Ví tổ chức", "Nhật ký hoạt động", "Vai trò",
      "Cài đặt tổ chức",
    ]);
  });

  it("giáo vụ: menu theo quyền (không Thành viên, không Phí sàn), có tiêu đề nhóm", async () => {
    login("ORG_ACADEMIC", true);
    mockPermissions(ACADEMIC);
    renderLayout();
    await screen.findByText("NOI DUNG TO CHUC");
    expect(menuLabels()).toEqual(["Tổng quan", "Lớp học", "Lịch tổng", "Chi nhánh & phòng", "Đơn nghỉ GV", "Bảng công"]);
    expect(screen.getByText("Đào tạo")).toBeTruthy();
  });

  it("kế toán: thấy Tổng quan, Bảng công, Phí sàn và Ví tổ chức", async () => {
    login("ORG_ACCOUNTANT", true);
    mockPermissions(ACCOUNTANT);
    renderLayout();
    await screen.findByText("NOI DUNG TO CHUC");
    expect(menuLabels()).toEqual(["Tổng quan", "Bảng công", "Phí sàn", "Ví tổ chức"]);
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

  it.each([["ORG_TEACHER"], ["QA3_MANAGER"]])(
    "org role không phải vai làm việc (%s): không vào dù server có quyền tổ chức, không hỏi quyền",
    async (role) => {
      login(role, true);
      mockPermissions([...ORG_PERMISSIONS]);
      renderLayout();
      expect(await screen.findByText(/chưa có vai quản lý ở tổ chức nào/)).toBeTruthy();
      expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
      expect(mockApi.get).not.toHaveBeenCalledWith("/auth/me/permissions");
    }
  );

  it("system role ORG_OWNER (không phải org role của tổ chức): không vào", async () => {
    login("ORG_OWNER", true, "system");
    mockPermissions([...ORG_PERMISSIONS]);
    renderLayout();
    expect(await screen.findByText(/chưa có vai quản lý ở tổ chức nào/)).toBeTruthy();
    expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
  });

  it("đã có quyền mà lần tải lại sau lỗi: giữ khu đang mở, không chuyển sang màn lỗi", async () => {
    login("ORG_ADMIN", true);
    mockPermissions([...ORG_PERMISSIONS]);
    const client = createTestQueryClient();
    renderLayout(client);
    await screen.findByText("NOI DUNG TO CHUC");
    mockPermissions("error");
    await act(async () => {
      await client.refetchQueries({ queryKey: ["auth", "org-permissions"] });
    });
    expect(screen.getByText("NOI DUNG TO CHUC")).toBeTruthy();
    expect(screen.queryByText(/Chưa kiểm tra được quyền/)).toBeNull();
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
    expect(await screen.findByText(/Chưa kiểm tra được quyền/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
    expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
  });

  it("vai quản lý tổ chức nhưng không có quyền nào: không vào, báo đúng lý do, lối ra là chọn vai khác", async () => {
    login("ORG_ADMIN", true);
    mockPermissions([]);
    renderLayout();
    expect(await screen.findByText(/chưa được cấp quyền quản lý nào/)).toBeTruthy();
    expect(screen.getByText("Quản trị tổ chức")).toBeTruthy();
    expect(screen.queryByText(/chưa có vai quản lý ở tổ chức nào/)).toBeNull();
    // Trang chủ của vai là /org: không đưa "Về trang chủ" quay lại chính trang chặn.
    expect(screen.getByRole("link", { name: "Chọn vai khác" }).getAttribute("href")).toBe("/login/role");
    expect(screen.queryByRole("link", { name: "Về trang chủ" })).toBeNull();
    expect(screen.queryByText("NOI DUNG TO CHUC")).toBeNull();
  });

  it("vai học viên: lối ra là trang chủ của vai", async () => {
    login("STUDENT", false);
    mockPermissions([]);
    renderLayout();
    await screen.findByText(/chưa có vai quản lý ở tổ chức nào/);
    expect(screen.getByRole("link", { name: "Về trang chủ" }).getAttribute("href")).toBe("/home");
  });
});
