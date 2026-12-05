/**
 * GD1 W1d: chọn phòng học cho lớp của tổ chức (hộp "Sửa thông tin lớp") và cho buổi lẻ (form "Thêm buổi học lẻ"). Lớp cá
 * nhân không có ô phòng; bỏ trống phòng của lớp gửi clear_room; 409 ERR_ROOM_BUSY báo ngay trong form kèm mã buổi trùng và
 * lối mở lịch tổng của phòng (khi xem được), không bật toast.
 */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast: toastMock }));

import { ClassInfoEditDialog } from "./class-info-edit-dialog";
import { ClassSessionForm } from "./class-session-form";
import { ApiError } from "@/lib/errors";
import { orgBranchKeys } from "@/hooks/queries/org-branch-keys";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";

const cls = {
  id: "k1",
  name: "Lớp K1",
  description: "",
  max_students: 30,
  start_date: "2026-12-02",
  end_date: "2027-01-30",
  student_count: 12,
};

const ROOMS = [
  { id: "r1", organization_id: "org-1", branch_id: "b1", branch_name: "Cầu Giấy", name: "Phòng 101", capacity: 30, status: "active" },
  { id: "r2", organization_id: "org-1", branch_id: "b1", branch_name: "Cầu Giấy", name: "Phòng 102", status: "active" },
  { id: "r3", organization_id: "org-1", branch_id: "b1", branch_name: "Cầu Giấy", name: "Phòng cũ", status: "inactive" },
];
const BRANCHES = [{ id: "b1", organization_id: "org-1", name: "Cầu Giấy", status: "active", room_count: 3 }];

const busy = () =>
  new ApiError(409, "ERR_ROOM_BUSY", "room busy", undefined, {
    code: "ERR_ROOM_BUSY",
    room_id: "r2",
    conflict_session_id: "abcdef12-3456-7890",
  });

function setup(opts: { permissions?: string[]; roomsStatus?: number } = {}) {
  api.get.mockImplementation(async (url: string) => {
    if (url === "/auth/me/permissions")
      return { data: { message: "ok", data: { permissions: opts.permissions ?? ["ORG_CLASSES_MANAGE"] } } };
    throw new Error(`GET không mong đợi: ${url}`);
  });
  api.request.mockImplementation(async (config: { method: string; url: string }) => {
    if (config.url === "/organizations/org-1/rooms") {
      if (opts.roomsStatus) return { status: opts.roomsStatus, data: { code: "ERR_FORBIDDEN", message: "x" }, headers: {} };
      return { status: 200, data: { message: "ok", data: ROOMS }, headers: {} };
    }
    if (config.url === "/organizations/org-1/branches") return { status: 200, data: { message: "ok", data: BRANCHES }, headers: {} };
    throw new Error(`request không mong đợi: ${config.method} ${config.url}`);
  });
}

async function pickRoom(user: ReturnType<typeof userEvent.setup>, name: string | RegExp) {
  await user.click(screen.getByRole("combobox", { name: "Phòng học" }));
  await user.click(await screen.findByRole("option", { name }));
}

beforeEach(() => {
  api.get.mockReset();
  api.request.mockReset();
  api.put.mockReset();
  api.post.mockReset();
  toastMock.success.mockReset();
  toastMock.error.mockReset();
  useAuthStore.setState({
    sessionStatus: "authenticated",
    isAuthenticated: true,
    user: { id: "u-1" } as never,
    activeUnifiedRole: { id: "ur-1", type: "organization", role_name: "ORG_ACADEMIC", organization_id: "org-1", display_name: "Giáo vụ" },
    activeOrg: { id: "org-1" } as never,
  });
});

describe("ClassInfoEditDialog — phòng của lớp tổ chức", () => {
  it("lớp cá nhân: không có ô phòng, không gọi danh sách phòng", () => {
    setup();
    renderWithProviders(<ClassInfoEditDialog cls={cls} open onOpenChange={vi.fn()} />);
    expect(screen.queryByRole("combobox", { name: "Phòng học" })).toBeNull();
    expect(api.request).not.toHaveBeenCalled();
  });

  it("khu giảng viên (vai ORG_TEACHER, không bật allowRoom): lớp tổ chức không có ô phòng, không gọi API phòng", () => {
    useAuthStore.setState({
      activeUnifiedRole: { id: "ur-t", type: "organization", role_name: "ORG_TEACHER", organization_id: "org-1", display_name: "Giảng viên" },
    });
    setup();
    renderWithProviders(<ClassInfoEditDialog cls={{ ...cls, organization_id: "org-1", room_id: "r1" }} open onOpenChange={vi.fn()} />);
    expect(screen.queryByRole("combobox", { name: "Phòng học" })).toBeNull();
    expect(api.request).not.toHaveBeenCalled();
  });

  it("chỉ đổi phòng vẫn lưu; lưu xong làm mới lịch tổng", async () => {
    setup();
    api.put.mockResolvedValue({ data: { message: "ok", data: { ...cls, course_id: "", room_id: "r2" } } });
    const user = userEvent.setup();
    const { queryClient } = renderWithProviders(
      <ClassInfoEditDialog allowRoom cls={{ ...cls, organization_id: "org-1" }} open onOpenChange={vi.fn()} />
    );
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Phòng học" }).hasAttribute("disabled")).toBe(false));
    await pickRoom(user, "Cầu Giấy · Phòng 102");
    await user.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: orgBranchKeys.scheduleAll() }));
  });

  it("không đổi gì: không gọi PUT", async () => {
    setup();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<ClassInfoEditDialog allowRoom cls={{ ...cls, organization_id: "org-1", room_id: "r1" }} open onOpenChange={onOpenChange} />);
    await user.click(screen.getByRole("button", { name: "Lưu" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(api.put).not.toHaveBeenCalled();
  });

  it.each([
    ["ERR_ROOM_INVALID", /Phòng đã chọn không dùng được/],
    ["ERR_ROOM_ORG_CLASS_ONLY", /Chỉ lớp của tổ chức mới gắn được phòng học/],
  ])("%s: câu lỗi ngay dưới ô phòng", async (code, text) => {
    setup();
    api.put.mockRejectedValue(new ApiError(400, code, "x"));
    const user = userEvent.setup();
    renderWithProviders(<ClassInfoEditDialog allowRoom cls={{ ...cls, organization_id: "org-1" }} open onOpenChange={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Phòng học" }).hasAttribute("disabled")).toBe(false));
    await pickRoom(user, "Cầu Giấy · Phòng 102");
    await user.click(screen.getByRole("button", { name: "Lưu" }));
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Phòng học" }).getAttribute("aria-invalid")).toBe("true");
  });

  it("chọn phòng gửi room_id; phòng ngưng hoạt động không chọn được", async () => {
    setup();
    api.put.mockResolvedValue({ data: { message: "ok", data: { ...cls, course_id: "", room_id: "r2" } } });
    const user = userEvent.setup();
    renderWithProviders(<ClassInfoEditDialog allowRoom cls={{ ...cls, organization_id: "org-1" }} open onOpenChange={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Phòng học" }).hasAttribute("disabled")).toBe(false));
    await user.click(screen.getByRole("combobox", { name: "Phòng học" }));
    expect(screen.queryByRole("option", { name: /Phòng cũ/ })).toBeNull();
    await user.click(await screen.findByRole("option", { name: "Cầu Giấy · Phòng 102" }));
    await user.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith("/classes/k1", { room_id: "r2" }));
  });

  it("bỏ phòng đang có gửi clear_room", async () => {
    setup();
    api.put.mockResolvedValue({ data: { message: "ok", data: { ...cls, course_id: "" } } });
    const user = userEvent.setup();
    renderWithProviders(<ClassInfoEditDialog allowRoom cls={{ ...cls, organization_id: "org-1", room_id: "r1" }} open onOpenChange={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Phòng học" }).textContent).toContain("Phòng 101 · 30 chỗ"));
    await pickRoom(user, "Không gắn phòng");
    await user.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith("/classes/k1", { clear_room: true }));
  });

  it("409 ERR_ROOM_BUSY: báo trong hộp kèm mã buổi trùng và lối mở lịch tổng của phòng", async () => {
    setup();
    api.put.mockRejectedValue(busy());
    const user = userEvent.setup();
    renderWithProviders(<ClassInfoEditDialog allowRoom cls={{ ...cls, organization_id: "org-1" }} open onOpenChange={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Phòng học" }).hasAttribute("disabled")).toBe(false));
    await pickRoom(user, "Cầu Giấy · Phòng 102");
    await user.click(screen.getByRole("button", { name: "Lưu" }));
    const alert = await screen.findByText(/Phòng đã có buổi học của lớp khác trùng giờ/);
    expect(alert.textContent).toContain("Mã buổi trùng: abcdef12");
    expect(within(alert).getByRole("link", { name: "Xem lịch tổng của phòng" }).getAttribute("href")).toBe("/org/schedule?room_id=r2");
    const field = screen.getByRole("combobox", { name: "Phòng học" });
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toContain(alert.id);
  });

  it("không xem được danh sách phòng (403): ô khoá kèm lời giải thích, phòng hiện tại giữ nguyên", async () => {
    setup({ roomsStatus: 403 });
    renderWithProviders(<ClassInfoEditDialog allowRoom cls={{ ...cls, organization_id: "org-1", room_id: "r1" }} open onOpenChange={vi.fn()} />);
    expect(await screen.findByText(/Không tải được danh sách phòng của tổ chức/)).toBeTruthy();
    const select = screen.getByRole("combobox", { name: "Phòng học" });
    expect(select.hasAttribute("disabled")).toBe(true);
    expect(select.textContent).toContain("Phòng hiện tại");
    expect(screen.queryByText(/ORG_/)).toBeNull();
  });

  it("lớp của tổ chức khác tổ chức đang chọn: không gọi danh sách phòng", () => {
    setup();
    renderWithProviders(<ClassInfoEditDialog allowRoom cls={{ ...cls, organization_id: "org-2" }} open onOpenChange={vi.fn()} />);
    expect(screen.getByText(/Chọn đúng tổ chức của lớp/)).toBeTruthy();
    expect(api.request).not.toHaveBeenCalled();
  });
});

describe("ClassSessionForm — phòng riêng của buổi", () => {
  async function fillSession(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText("Ngày học"), "2026-12-10");
    await user.type(screen.getByLabelText("Giờ bắt đầu"), "0800");
    await user.type(screen.getByLabelText("Giờ kết thúc"), "0930");
  }

  it("lớp cá nhân: không có ô phòng", () => {
    setup();
    renderWithProviders(<ClassSessionForm classId="k1" onClose={vi.fn()} />);
    expect(screen.queryByRole("combobox", { name: "Phòng học" })).toBeNull();
  });

  it("mặc định dùng phòng của lớp (không gửi room_id); chọn phòng thì gửi room_id", async () => {
    setup();
    api.post.mockResolvedValue({ data: { message: "ok", data: { id: "s9" } } });
    const user = userEvent.setup();
    renderWithProviders(<ClassSessionForm classId="k1" organizationId="org-1" onClose={vi.fn()} />);
    expect(screen.getByRole("combobox", { name: "Phòng học" }).textContent).toContain("Dùng phòng của lớp");
    await fillSession(user);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Phòng học" }).hasAttribute("disabled")).toBe(false));
    await pickRoom(user, "Cầu Giấy · Phòng 101 · 30 chỗ");
    await user.click(screen.getByRole("button", { name: "Thêm buổi học" }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post.mock.calls[0][1]).toMatchObject({ date: "2026-12-10", room_id: "r1" });
  });

  it("409 ERR_ROOM_BUSY: báo ngay trong form, không bật toast; link lịch tổng lọc đúng ngày và phòng", async () => {
    setup();
    api.post.mockRejectedValue(busy());
    const user = userEvent.setup();
    renderWithProviders(<ClassSessionForm classId="k1" organizationId="org-1" onClose={vi.fn()} />);
    await fillSession(user);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Phòng học" }).hasAttribute("disabled")).toBe(false));
    await pickRoom(user, "Cầu Giấy · Phòng 102");
    await user.click(screen.getByRole("button", { name: "Thêm buổi học" }));
    const alert = await screen.findByText(/Phòng đã có buổi học của lớp khác trùng giờ/);
    expect(alert.textContent).toContain("abcdef12");
    expect(within(alert).getByRole("link").getAttribute("href")).toBe("/org/schedule?room_id=r2&from=2026-12-10&to=2026-12-10");
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it("ERR_ROOM_INVALID: báo dưới ô phòng, không bật toast", async () => {
    setup();
    api.post.mockRejectedValue(new ApiError(400, "ERR_ROOM_INVALID", "x"));
    const user = userEvent.setup();
    renderWithProviders(<ClassSessionForm classId="k1" organizationId="org-1" onClose={vi.fn()} />);
    await fillSession(user);
    await user.click(screen.getByRole("button", { name: "Thêm buổi học" }));
    expect(await screen.findByText(/Phòng đã chọn không dùng được/)).toBeTruthy();
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it("lỗi không liên quan tới phòng (trùng giờ) vẫn báo bằng toast", async () => {
    setup();
    api.post.mockRejectedValue(new ApiError(409, "UNKNOWN", "overlap"));
    const user = userEvent.setup();
    renderWithProviders(<ClassSessionForm classId="k1" organizationId="org-1" onClose={vi.fn()} />);
    await fillSession(user);
    await user.click(screen.getByRole("button", { name: "Thêm buổi học" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith("Không thể tạo buổi học", expect.anything()));
  });

  it("lớp cá nhân: cả lỗi phòng cũng đi toast như cũ", async () => {
    setup();
    api.post.mockRejectedValue(new ApiError(400, "ERR_ROOM_ORG_CLASS_ONLY", "x"));
    const user = userEvent.setup();
    renderWithProviders(<ClassSessionForm classId="k1" onClose={vi.fn()} />);
    await fillSession(user);
    await user.click(screen.getByRole("button", { name: "Thêm buổi học" }));
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith("Không thể tạo buổi học", { description: "Chỉ lớp của tổ chức mới gắn được phòng học." })
    );
  });

  it("tạo buổi xong làm mới lịch tổng", async () => {
    setup();
    api.post.mockResolvedValue({ data: { message: "ok", data: { id: "s9" } } });
    const user = userEvent.setup();
    const { queryClient } = renderWithProviders(<ClassSessionForm classId="k1" organizationId="org-1" onClose={vi.fn()} />);
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    await fillSession(user);
    await user.click(screen.getByRole("button", { name: "Thêm buổi học" }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: orgBranchKeys.scheduleAll() }));
  });

  it("người không xem được lịch tổng: chỉ có câu lỗi và mã buổi, không có link", async () => {
    setup({ permissions: ["ORG_BRANCHES_MANAGE"] });
    api.post.mockRejectedValue(busy());
    const user = userEvent.setup();
    renderWithProviders(<ClassSessionForm classId="k1" organizationId="org-1" onClose={vi.fn()} />);
    await fillSession(user);
    await user.click(screen.getByRole("button", { name: "Thêm buổi học" }));
    const alert = await screen.findByText(/Phòng đã có buổi học của lớp khác trùng giờ/);
    expect(within(alert).queryByRole("link")).toBeNull();
  });
});
