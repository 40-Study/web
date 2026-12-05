/**
 * GD1 W1d: /org/branches — chi nhánh và phòng học của tổ chức đang chọn. Cổng đọc theo quyền quản lý chi nhánh / xem lớp /
 * xếp lịch, ghi chỉ với quyền quản lý chi nhánh (hoặc chủ tổ chức); phòng xếp dưới chi nhánh trong một danh sách; thêm /
 * sửa / xoá qua hộp thoại với câu lỗi theo code; tổ chức quá hạn phí sàn chỉ xem.
 */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toastMock }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/org/branches",
}));
const fee = vi.hoisted(() => ({ locked: false }));
vi.mock("@/hooks/queries/use-platform-fee", async (importOriginal) => ({
  platformFeeKeys: (await importOriginal<typeof import("@/hooks/queries/use-platform-fee")>()).platformFeeKeys,
  useOrgFeeLocked: () => fee.locked,
}));

import OrgBranchesPage from "./page";
import type { OrgBranch, OrgRoom } from "@/services/org-branch.service";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";
import { ORG_PLACE_FEE_LOCKED_MESSAGE } from "@/lib/org-rooms";

const branch = (o: Partial<OrgBranch> = {}): OrgBranch => ({
  id: "b1",
  organization_id: "org-1",
  name: "Cơ sở Cầu Giấy",
  address: "1 Xuân Thuỷ",
  status: "active",
  room_count: 1,
  created_at: "",
  updated_at: "",
  ...o,
});
const room = (o: Partial<OrgRoom> = {}): OrgRoom => ({
  id: "r1",
  organization_id: "org-1",
  branch_id: "b1",
  branch_name: "Cơ sở Cầu Giấy",
  name: "Phòng 101",
  capacity: 30,
  status: "active",
  created_at: "",
  updated_at: "",
  ...o,
});

type Err = { status: number; code: string; message?: string };
type RequestConfig = { method: string; url: string; params?: Record<string, unknown>; data?: Record<string, unknown> };

interface Setup {
  permissions?: string[];
  roleName?: string;
  branches?: OrgBranch[];
  rooms?: OrgRoom[];
  writeError?: Err;
}

function setup(opts: Setup = {}) {
  useAuthStore.setState({
    activeUnifiedRole: {
      id: "ur-1",
      type: "organization",
      role_name: opts.roleName ?? "ORG_ADMIN",
      organization_id: "org-1",
      display_name: "Quản trị",
    },
    activeOrg: { id: "org-1" } as never,
  });
  api.get.mockImplementation(async (url: string) => {
    if (url === "/auth/me/permissions")
      return { data: { message: "ok", data: { permissions: opts.permissions ?? ["ORG_BRANCHES_MANAGE"] } } };
    throw new Error(`GET không mong đợi: ${url}`);
  });
  api.request.mockImplementation(async (config: RequestConfig) => {
    const ok = (data: unknown, status = 200) => ({ status, data: { message: "ok", data }, headers: {} });
    if (config.method === "GET" && config.url === "/organizations/org-1/branches") return ok(opts.branches ?? [branch()]);
    if (config.method === "GET" && config.url === "/organizations/org-1/rooms") return ok(opts.rooms ?? [room()]);
    if (opts.writeError) return { status: opts.writeError.status, data: { message: "x", ...opts.writeError }, headers: {} };
    if (config.method === "POST" && config.url === "/organizations/org-1/branches") return ok(branch({ id: "b2" }), 201);
    if (config.method === "PUT" && config.url.startsWith("/organizations/org-1/rooms/")) return ok(room());
    if (config.method === "PUT" && config.url.startsWith("/organizations/org-1/branches/")) return ok(branch());
    if (config.method === "DELETE") return { status: 200, data: { message: "ok" }, headers: {} };
    throw new Error(`request không mong đợi: ${config.method} ${config.url}`);
  });
}

const calls = (method: string, url?: string) =>
  api.request.mock.calls.map(([c]) => c as RequestConfig).filter((c) => c.method === method && (!url || c.url === url));

describe("/org/branches", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.request.mockReset();
    toastMock.success.mockReset();
    toastMock.error.mockReset();
    fee.locked = false;
    useAuthStore.setState({ sessionStatus: "authenticated", isAuthenticated: true, user: { id: "u-1" } as never });
  });

  it("không có quyền đọc: báo không có quyền, không gọi API, không lộ mã quyền", async () => {
    setup({ permissions: ["ORG_FINANCE_VIEW"] });
    renderWithProviders(<OrgBranchesPage />);
    expect(await screen.findByText("Bạn không có quyền xem chi nhánh và phòng học")).toBeTruthy();
    expect(calls("GET")).toHaveLength(0);
    expect(screen.queryByText(/ORG_/)).toBeNull();
  });

  it("chỉ quyền xem lớp: xem danh sách, phòng xếp dưới chi nhánh, không có nút ghi", async () => {
    setup({ permissions: ["ORG_CLASSES_VIEW"] });
    renderWithProviders(<OrgBranchesPage />);
    const list = await screen.findByRole("list", { name: "Danh sách chi nhánh" });
    expect(within(list).getByText("Cơ sở Cầu Giấy")).toBeTruthy();
    const rooms = within(list).getByRole("list", { name: "Phòng của Cơ sở Cầu Giấy" });
    expect(within(rooms).getByText(/Phòng 101 · 30 chỗ/)).toBeTruthy();
    expect(screen.getByText(/chế độ chỉ đọc/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Thêm chi nhánh/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Xoá phòng/ })).toBeNull();
  });

  it("chủ tổ chức ghi được dù tập quyền chưa có quyền quản lý chi nhánh", async () => {
    setup({ permissions: ["ORG_MEMBERS_MANAGE"], roleName: "ORG_OWNER" });
    renderWithProviders(<OrgBranchesPage />);
    expect(await screen.findByRole("button", { name: /Thêm chi nhánh/ })).toBeTruthy();
  });

  it("thêm chi nhánh: gửi tên/địa chỉ đã cắt khoảng trắng, báo thành công", async () => {
    setup();
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: /Thêm chi nhánh/ }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/Tên chi nhánh/), "  Cơ sở Hà Đông ");
    await user.click(within(dialog).getByRole("button", { name: "Thêm chi nhánh" }));
    await waitFor(() => expect(calls("POST")).toHaveLength(1));
    expect(calls("POST")[0].data).toEqual({ name: "Cơ sở Hà Đông", address: undefined, status: "active" });
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Đã thêm chi nhánh"));
  });

  it("tên rỗng không gọi API; trùng tên báo ngay dưới ô tên", async () => {
    setup({ writeError: { status: 409, code: "ERR_BRANCH_NAME_TAKEN" } });
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: /Thêm chi nhánh/ }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Thêm chi nhánh" }));
    expect(within(dialog).getByText("Hãy nhập tên chi nhánh.")).toBeTruthy();
    expect(calls("POST")).toHaveLength(0);
    await user.type(within(dialog).getByLabelText(/Tên chi nhánh/), "Cơ sở Cầu Giấy");
    await user.click(within(dialog).getByRole("button", { name: "Thêm chi nhánh" }));
    expect(await within(dialog).findByText("Tổ chức đã có chi nhánh trùng tên này. Hãy đặt tên khác.")).toBeTruthy();
    expect(within(dialog).getByLabelText(/Tên chi nhánh/).getAttribute("aria-invalid")).toBe("true");
  });

  it("xoá chi nhánh còn phòng: câu lỗi tiếng Việt theo code", async () => {
    setup({ writeError: { status: 409, code: "ERR_BRANCH_HAS_ROOMS" } });
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: "Xoá chi nhánh Cơ sở Cầu Giấy" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Xoá" }));
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(expect.stringContaining("Chi nhánh còn phòng học nên chưa xoá được"))
    );
    expect(calls("DELETE", "/organizations/org-1/branches/b1")).toHaveLength(1);
  });

  it("xoá phòng đang dùng: báo ERR_ROOM_IN_USE", async () => {
    setup({ writeError: { status: 409, code: "ERR_ROOM_IN_USE" } });
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: "Xoá phòng Phòng 101" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Xoá" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringContaining("Phòng đang được dùng")));
  });

  it("sửa phòng: xoá trắng sức chứa gửi clear_capacity, chỉ gửi trường đã đổi", async () => {
    setup();
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: "Sửa phòng Phòng 101" }));
    const dialog = await screen.findByRole("dialog");
    await user.clear(within(dialog).getByLabelText("Sức chứa"));
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(calls("PUT")).toHaveLength(1));
    expect(calls("PUT")[0]).toMatchObject({ url: "/organizations/org-1/rooms/r1", data: { clear_capacity: true } });
  });

  it("sửa chi nhánh: xoá trắng địa chỉ gửi address \"\"", async () => {
    setup();
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: "Sửa chi nhánh Cơ sở Cầu Giấy" }));
    const dialog = await screen.findByRole("dialog");
    await user.clear(within(dialog).getByLabelText("Địa chỉ"));
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(calls("PUT")).toHaveLength(1));
    expect(calls("PUT")[0]).toMatchObject({ url: "/organizations/org-1/branches/b1", data: { address: "" } });
  });

  it("không đổi gì: không gọi PUT, vẫn đóng hộp", async () => {
    setup();
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: "Sửa phòng Phòng 101" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls("PUT")).toHaveLength(0);
  });

  it("bản ghi vừa bị xoá ở nơi khác (404): báo, đóng hộp, làm mới danh sách", async () => {
    setup({ writeError: { status: 404, code: "ERR_ROOM_NOT_FOUND" } });
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: "Sửa phòng Phòng 101" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/Tên phòng/), "x");
    const before = calls("GET", "/organizations/org-1/rooms").length;
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringContaining("Không tìm thấy phòng học này")));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(calls("GET", "/organizations/org-1/rooms").length).toBeGreaterThan(before));
  });

  it("sức chứa sai không gọi API", async () => {
    setup();
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: "Sửa phòng Phòng 101" }));
    const dialog = await screen.findByRole("dialog");
    await user.clear(within(dialog).getByLabelText("Sức chứa"));
    await user.type(within(dialog).getByLabelText("Sức chứa"), "0");
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(within(dialog).getByText(/Nhập số nguyên từ 1/)).toBeTruthy();
    expect(calls("PUT")).toHaveLength(0);
  });

  it("tổ chức quá hạn phí sàn: nút ghi khoá kèm lời giải thích, bấm không mở hộp", async () => {
    fee.locked = true;
    setup();
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    const add = await screen.findByRole("button", { name: /Thêm chi nhánh/ });
    expect(add.getAttribute("aria-disabled")).toBe("true");
    const hint = screen.getByText(ORG_PLACE_FEE_LOCKED_MESSAGE);
    expect(add.getAttribute("aria-describedby")).toBe(hint.id);
    await user.click(add);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Xoá phòng Phòng 101" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("lần ghi bị 403 PLATFORM_FEE_EXPIRED: báo trong hộp và chuyển trang sang chỉ đọc", async () => {
    setup({ writeError: { status: 403, code: "PLATFORM_FEE_EXPIRED" } });
    const user = userEvent.setup();
    renderWithProviders(<OrgBranchesPage />);
    await user.click(await screen.findByRole("button", { name: /Thêm chi nhánh/ }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/Tên chi nhánh/), "Cơ sở mới");
    await user.click(within(dialog).getByRole("button", { name: "Thêm chi nhánh" }));
    expect(await within(dialog).findByText(ORG_PLACE_FEE_LOCKED_MESSAGE)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Huỷ" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Thêm chi nhánh/ }).getAttribute("aria-disabled")).toBe("true"));
  });
});
