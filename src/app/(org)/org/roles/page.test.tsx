/**
 * GD0 W0c: /org/roles — danh sách vai trò tổ chức, vai Chủ tổ chức chỉ xem, tạo vai kèm quyền, sửa quyền, lỗi tên giữ
 * riêng, xoá có xác nhận, cổng trang theo ORG_ROLES_MANAGE (useOrgPermissions, GET /auth/me/permissions).
 */

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
vi.mock("@/hooks/queries/use-org-area", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/queries/use-org-area")>()),
  useActiveOrgId: () => "org-1",
}));

import OrgRolesPage from "./page";
import { ApiError } from "@/lib/errors";
import { useAuthStore } from "@/stores/auth.store";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const perm = (name: string, description: string) => ({
  id: `p-${name}`,
  name,
  description,
  status: "active",
});
const CATALOG = [
  perm("ORG_MEMBERS_MANAGE", "Mời hoặc xoá thành viên"),
  perm("ORG_ROLES_MANAGE", "Phân quyền vai trò"),
  perm("ORG_COURSES_VIEW", "Xem khoá học"),
  perm("ORG_CLASSES_VIEW", "Xem lớp học"),
  perm("ORG_STUDENTS_VIEW", "Xem học viên"),
  perm("ORG_STAFF_VIEW", "Xem nhân sự"),
  perm("ORG_FINANCE_VIEW", "Xem tài chính"),
];

const ROLES = [
  {
    id: "r-custom",
    name: "Trợ giảng",
    organization_id: "org-1",
    description: "Hỗ trợ lớp",
    status: "active",
  },
  {
    id: "r-owner",
    name: "ORG_OWNER",
    organization_id: "org-1",
    description: "Chủ",
    status: "active",
  },
  { id: "r-admin", name: "ORG_ADMIN", organization_id: "org-1", status: "active" },
  { id: "r-academic", name: "ORG_ACADEMIC", organization_id: "org-1", status: "active" },
];

// Quyền vai đang giữ nhưng không thuộc nhóm nào của ô chọn (vd. quyền backend đã bỏ).
const LEGACY = perm("OLD_PERM", "Quyền cũ");

const ROLE_PERMS: Record<string, object[]> = {
  "r-owner": [...CATALOG, LEGACY],
  "r-admin": CATALOG.slice(0, 3),
  "r-academic": [CATALOG[3]],
  "r-custom": [CATALOG[3], LEGACY],
  "r-new": [],
};

function mockGets(opts: { permissions?: string[]; roles?: object[] } = {}) {
  mockApi.get.mockImplementation(async (url: string) => {
    if (url === "/auth/me/permissions")
      return envelope({
        permissions: opts.permissions ?? ["ORG_ROLES_MANAGE", "ORG_MEMBERS_MANAGE"],
      });
    if (url === "/org-roles")
      return envelope({ roles: opts.roles ?? ROLES, total: ROLES.length, page: 1, page_size: 100 });
    const m = /^\/org-roles\/([^/]+)\/permissions$/.exec(url);
    if (m && ROLE_PERMS[m[1]]) return envelope(ROLE_PERMS[m[1]]);
    throw new Error(`GET không mong đợi: ${url}`);
  });
}

function renderPage() {
  return renderWithProviders(<OrgRolesPage />);
}

async function openEditor(buttonName: RegExp) {
  fireEvent.click(await screen.findByRole("button", { name: buttonName }));
  return screen.findByRole("dialog");
}

describe("/org/roles", () => {
  beforeEach(() => {
    resetMockApi();
    useAuthStore.setState({
      sessionStatus: "authenticated",
      isAuthenticated: true,
      user: { id: "u-1" } as never,
      // useOrgPermissions đọc tổ chức từ vai đang dùng (org role của org-1).
      activeUnifiedRole: {
        id: "ur-1",
        type: "organization",
        role_name: "ORG_ADMIN",
        organization_id: "org-1",
        display_name: "Quản trị tổ chức",
      },
    });
  });

  it("liệt kê vai: nhãn tiếng Việt cho vai mặc định, mô tả, trạng thái; vai mặc định không có nút xoá", async () => {
    mockGets();
    renderPage();
    const list = await screen.findByRole("list", { name: "Danh sách vai trò" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(within(list).getByRole("heading", { name: "Chủ tổ chức" })).toBeTruthy();
    expect(within(list).getByRole("heading", { name: "Quản trị tổ chức" })).toBeTruthy();
    expect(within(list).getByRole("heading", { name: "Giáo vụ" })).toBeTruthy();
    expect(within(list).getByRole("heading", { name: "Trợ giảng" })).toBeTruthy();
    expect(within(list).getByText("Hỗ trợ lớp")).toBeTruthy();
    expect(within(list).getAllByText("Đang dùng")).toHaveLength(4);

    expect(screen.getByRole("button", { name: "Xoá vai trò Trợ giảng" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Xoá vai trò Quản trị tổ chức" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Xoá vai trò Chủ tổ chức" })).toBeNull();
  });

  it("vai Chủ tổ chức chỉ xem: có ghi chú, ô quyền bị khoá, không có nút lưu", async () => {
    mockGets();
    renderPage();
    expect(await screen.findByText("Vai Chủ tổ chức luôn có toàn bộ quyền.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sửa vai trò Chủ tổ chức" })).toBeNull();

    const dialog = await openEditor(/Xem quyền vai trò Chủ tổ chức/);
    expect(within(dialog).getByText(/Vai Chủ tổ chức luôn có toàn bộ quyền/)).toBeTruthy();
    const boxes = await within(dialog).findAllByRole("checkbox");
    expect(boxes).toHaveLength(CATALOG.length);
    boxes.forEach((box) => {
      expect(box.getAttribute("aria-checked")).toBe("true");
      expect((box as HTMLButtonElement).disabled).toBe(true);
    });
    expect(within(dialog).queryByRole("button", { name: /Lưu vai trò/ })).toBeNull();
    expect(within(dialog).queryByLabelText("Tên vai trò")).toBeNull();
  });

  it("tạo vai: gửi tên, mô tả, tổ chức rồi đặt đúng id quyền đã chọn; quyền chia theo nhóm", async () => {
    mockGets();
    mockApi.post.mockResolvedValue(
      envelope({ id: "r-new", name: "Thu ngân", organization_id: "org-1" })
    );
    mockApi.put.mockResolvedValue(envelope(null));
    renderPage();

    const dialog = await openEditor(/^Tạo vai trò$/);
    expect(await within(dialog).findByRole("group", { name: "Chung" })).toBeTruthy();
    expect(within(dialog).getByRole("group", { name: "Tài chính" })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Tên vai trò"), {
      target: { value: "  Thu ngân " },
    });
    fireEvent.change(within(dialog).getByLabelText("Mô tả"), { target: { value: "Thu học phí" } });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Xem tài chính/ }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Xem học viên/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Tạo vai trò" }));

    await waitFor(() => expect(mockApi.put).toHaveBeenCalled());
    expect(mockApi.post).toHaveBeenCalledWith("/org-roles", {
      name: "Thu ngân",
      organization_id: "org-1",
      description: "Thu học phí",
    });
    const [url, body] = mockApi.put.mock.calls[0];
    expect(url).toBe("/org-roles/r-new/permissions");
    expect([...(body as { permission_ids: string[] }).permission_ids].sort()).toEqual(
      ["p-ORG_FINANCE_VIEW", "p-ORG_STUDENTS_VIEW"].sort()
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("sửa quyền vai mặc định: nạp quyền hiện có, không cho đổi tên, PUT toàn bộ quyền mới", async () => {
    mockGets();
    mockApi.put.mockResolvedValue(envelope(null));
    renderPage();

    const dialog = await openEditor(/Sửa vai trò Quản trị tổ chức/);
    const members = await within(dialog).findByRole("checkbox", {
      name: /Mời hoặc xoá thành viên/,
    });
    expect(members.getAttribute("aria-checked")).toBe("true");
    expect(within(dialog).queryByLabelText("Tên vai trò")).toBeNull();

    fireEvent.click(members);
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Xem nhân sự/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu vai trò" }));

    await waitFor(() => expect(mockApi.put).toHaveBeenCalledTimes(1));
    const [url, body] = mockApi.put.mock.calls[0];
    expect(url).toBe("/org-roles/r-admin/permissions");
    expect([...(body as { permission_ids: string[] }).permission_ids].sort()).toEqual(
      ["p-ORG_COURSES_VIEW", "p-ORG_ROLES_MANAGE", "p-ORG_STAFF_VIEW"].sort()
    );
  });

  it("đổi tên vai tự tạo sang tên giữ riêng: hiện lỗi tiếng Việt dưới ô tên, giữ hộp thoại", async () => {
    mockGets();
    mockApi.put.mockRejectedValue(new ApiError(400, "ROLE_NAME_RESERVED", "reserved"));
    renderPage();

    const dialog = await openEditor(/Sửa vai trò Trợ giảng/);
    await within(dialog).findAllByRole("checkbox");
    fireEvent.change(within(dialog).getByLabelText("Tên vai trò"), {
      target: { value: "ORG_ADMIN" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu vai trò" }));

    expect(await within(dialog).findByText(/trùng tên vai hệ thống/)).toBeTruthy();
    expect(mockApi.put).toHaveBeenCalledWith("/org-roles/r-custom", {
      name: "ORG_ADMIN",
      description: "Hỗ trợ lớp",
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("tạo vai xong nhưng gán quyền lỗi: chuyển sang sửa vai mới, giữ các ô đã tick", async () => {
    mockGets();
    mockApi.post.mockResolvedValue(
      envelope({ id: "r-new", name: "Thu ngân", organization_id: "org-1" })
    );
    mockApi.put.mockRejectedValue(new ApiError(500, "UNKNOWN", "boom"));
    renderPage();

    const dialog = await openEditor(/^Tạo vai trò$/);
    fireEvent.change(within(dialog).getByLabelText("Tên vai trò"), {
      target: { value: "Thu ngân" },
    });
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: /Xem tài chính/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Tạo vai trò" }));

    const edit = await screen.findByRole("dialog", { name: /Sửa vai trò Thu ngân/ });
    expect((await within(edit).findByRole("alert")).textContent).toMatch(
      /Đã tạo vai trò nhưng chưa lưu được quyền/
    );
    const finance = await within(edit).findByRole("checkbox", { name: /Xem tài chính/ });
    expect(finance.getAttribute("aria-checked")).toBe("true");

    // Lưu lại: chỉ gửi phần quyền cho vai đã tạo, không tạo vai lần nữa.
    mockApi.put.mockReset();
    mockApi.put.mockResolvedValue(envelope(null));
    fireEvent.click(within(edit).getByRole("button", { name: "Lưu vai trò" }));
    await waitFor(() =>
      expect(mockApi.put).toHaveBeenCalledWith("/org-roles/r-new/permissions", {
        permission_ids: ["p-ORG_FINANCE_VIEW"],
      })
    );
    expect(mockApi.post).toHaveBeenCalledTimes(1);
  });

  it("bỏ tick hết quyền: chỉ gọi DELETE các quyền đang có, không PUT danh sách rỗng", async () => {
    mockGets();
    mockApi.delete.mockResolvedValue(envelope(null));
    renderPage();

    const dialog = await openEditor(/Sửa vai trò Giáo vụ/);
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: /Xem lớp học/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu vai trò" }));

    await waitFor(() =>
      expect(mockApi.delete).toHaveBeenCalledWith("/org-roles/r-academic/permissions", {
        data: { permission_ids: ["p-ORG_CLASSES_VIEW"] },
      })
    );
    expect(mockApi.put).not.toHaveBeenCalled();
  });

  it("không đổi gì mà bấm lưu: không gửi request nào, đóng hộp thoại", async () => {
    mockGets();
    renderPage();

    const dialog = await openEditor(/Sửa vai trò Quản trị tổ chức/);
    await within(dialog).findAllByRole("checkbox");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu vai trò" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mockApi.put).not.toHaveBeenCalled();
    expect(mockApi.post).not.toHaveBeenCalled();
    expect(mockApi.delete).not.toHaveBeenCalled();
  });

  it("đổi mô tả lưu được nhưng lưu quyền lỗi: báo rõ phần nào đã lưu", async () => {
    mockGets();
    mockApi.put.mockImplementation(async (url: string) => {
      if (url === "/org-roles/r-custom") return envelope({ id: "r-custom", name: "Trợ giảng" });
      throw new ApiError(500, "UNKNOWN", "boom");
    });
    renderPage();

    const dialog = await openEditor(/Sửa vai trò Trợ giảng/);
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: /Xem nhân sự/ }));
    fireEvent.change(within(dialog).getByLabelText("Mô tả"), {
      target: { value: "Hỗ trợ lớp tối" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu vai trò" }));

    expect((await within(dialog).findByRole("alert")).textContent).toMatch(
      /Đã lưu tên và mô tả nhưng chưa lưu được quyền/
    );
    expect(mockApi.put).toHaveBeenCalledWith("/org-roles/r-custom", {
      description: "Hỗ trợ lớp tối",
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("quyền ngoài danh mục: không có nhóm 'Khác', có thông báo, chỉ đổi mô tả thì không đụng tới quyền", async () => {
    mockGets();
    mockApi.put.mockResolvedValue(envelope({ id: "r-custom", name: "Trợ giảng" }));
    renderPage();

    const dialog = await openEditor(/Sửa vai trò Trợ giảng/);
    await within(dialog).findAllByRole("checkbox");
    expect(within(dialog).queryByRole("group", { name: "Khác" })).toBeNull();
    expect(within(dialog).getByText(/đang có quyền không còn trong danh mục/)).toBeTruthy();
    expect(within(dialog).getByText("OLD_PERM")).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText("Mô tả"), { target: { value: "Mô tả mới" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu vai trò" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mockApi.put).toHaveBeenCalledTimes(1);
    expect(mockApi.put).toHaveBeenCalledWith("/org-roles/r-custom", { description: "Mô tả mới" });
    expect(mockApi.delete).not.toHaveBeenCalled();
  });

  it("thiếu vai Chủ tổ chức: báo danh mục quyền chưa có thay vì tải mãi, Thử lại tải lại danh sách vai", async () => {
    mockGets({ roles: ROLES.filter((r) => r.id !== "r-owner") });
    renderPage();

    const dialog = await openEditor(/^Tạo vai trò$/);
    expect(await within(dialog).findByText(/Tổ chức chưa có danh mục quyền/)).toBeTruthy();
    expect(
      (within(dialog).getByRole("button", { name: "Tạo vai trò" }) as HTMLButtonElement).disabled
    ).toBe(true);
    const before = mockApi.get.mock.calls.filter((c) => c[0] === "/org-roles").length;
    fireEvent.click(within(dialog).getByRole("button", { name: /Thử lại/ }));
    await waitFor(() =>
      expect(mockApi.get.mock.calls.filter((c) => c[0] === "/org-roles").length).toBeGreaterThan(
        before
      )
    );
  });

  it("tên quá ngắn bị chặn ở web, không gọi API", async () => {
    mockGets();
    renderPage();
    const dialog = await openEditor(/^Tạo vai trò$/);
    await within(dialog).findAllByRole("checkbox");
    fireEvent.change(within(dialog).getByLabelText("Tên vai trò"), { target: { value: " a " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Tạo vai trò" }));
    expect(await within(dialog).findByText(/Tên vai trò cần từ 2 đến 100 ký tự/)).toBeTruthy();
    expect(mockApi.post).not.toHaveBeenCalled();
  });

  it("xoá vai tự tạo cần xác nhận rồi mới gọi DELETE", async () => {
    mockGets();
    mockApi.delete.mockResolvedValue(envelope(null));
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Xoá vai trò Trợ giảng" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Xoá vai trò "Trợ giảng"\?/)).toBeTruthy();
    expect(mockApi.delete).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá vai trò" }));
    await waitFor(() => expect(mockApi.delete).toHaveBeenCalledWith("/org-roles/r-custom"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("xoá lỗi vì vai còn người giữ: giữ hộp thoại và báo lý do", async () => {
    mockGets();
    mockApi.delete.mockRejectedValue(new ApiError(409, "ROLE_IN_USE", "in use"));
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Xoá vai trò Trợ giảng" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá vai trò" }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(
      /đang được gán cho thành viên/
    );
  });

  it("cổng trang: không có ORG_ROLES_MANAGE thì chặn và không tải danh sách vai", async () => {
    mockGets({ permissions: ["ORG_MEMBERS_MANAGE", "ORG_DASHBOARD_VIEW"] });
    renderPage();
    expect(await screen.findByText("Bạn không có quyền quản lý vai trò")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Tạo vai trò/ })).toBeNull();
    expect(mockApi.get.mock.calls.map((c) => c[0])).not.toContain("/org-roles");
  });

  it("cổng trang: phiên đang kiểm thì chờ, không báo thiếu quyền", async () => {
    mockGets();
    useAuthStore.setState({ sessionStatus: "checking" });
    renderPage();
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByText("Bạn không có quyền quản lý vai trò")).toBeNull();
    expect(mockApi.get).not.toHaveBeenCalled();
  });

  it("cổng trang: vai đang dùng không gắn tổ chức thì chặn, không gọi quyền", async () => {
    mockGets();
    useAuthStore.setState({
      activeUnifiedRole: {
        id: "sys-1",
        type: "system",
        role_name: "TEACHER",
        display_name: "Giảng viên",
      },
    });
    renderPage();
    expect(await screen.findByText("Bạn không có quyền quản lý vai trò")).toBeTruthy();
    expect(screen.queryByText(/ORG_ROLES_MANAGE/)).toBeNull();
    expect(mockApi.get).not.toHaveBeenCalled();
  });

  it("lưu vai xong thì tải lại quyền tổ chức (người dùng có thể vừa sửa vai của chính mình)", async () => {
    mockGets();
    mockApi.put.mockResolvedValue(envelope(null));
    renderPage();
    const dialog = await openEditor(/Sửa vai trò Giáo vụ/);
    const before = mockApi.get.mock.calls.filter((c) => c[0] === "/auth/me/permissions").length;
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: /Xem học viên/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu vai trò" }));
    await waitFor(() =>
      expect(
        mockApi.get.mock.calls.filter((c) => c[0] === "/auth/me/permissions").length
      ).toBeGreaterThan(before)
    );
  });

  it("cổng trang: lỗi tải quyền thì không mở trang (thất bại đóng)", async () => {
    mockApi.get.mockImplementation(async (url: string) => {
      if (url === "/auth/me/permissions") throw new ApiError(500, "UNKNOWN", "boom");
      throw new Error(`GET không mong đợi: ${url}`);
    });
    renderPage();
    expect(await screen.findByRole("button", { name: /Thử lại/ })).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Danh sách vai trò" })).toBeNull();
  });
});
