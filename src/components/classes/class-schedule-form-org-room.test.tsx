/**
 * Lịch học tuần của lớp tổ chức chọn phòng từ danh sách phòng của tổ chức (như form buổi lẻ / sửa lớp) và ghi TÊN phòng vào
 * lịch; lớp cá nhân vẫn nhập tay. Chưa đụng tới ô phòng khi sửa thì giữ nguyên chuỗi phòng cũ.
 */
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast: toastMock }));

import { ClassScheduleForm } from "./class-schedule-form";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";

const ROOMS = [
  { id: "r1", organization_id: "org-1", branch_id: "b1", branch_name: "Cầu Giấy", name: "P.101", capacity: 30, status: "active" },
  { id: "r2", organization_id: "org-1", branch_id: "b1", branch_name: "Cầu Giấy", name: "P.102", status: "active" },
];
const BRANCHES = [{ id: "b1", organization_id: "org-1", name: "Cầu Giấy", status: "active", room_count: 2 }];

const SCHEDULE = {
  id: "sch1",
  class_id: "c1",
  day_of_week: 3,
  start_time: "18:00",
  end_time: "20:00",
  room: "P.101",
  is_active: true,
  effective_from: "2026-12-02T00:00:00Z",
};

function setup() {
  api.get.mockImplementation(async (url: string) => {
    if (url === "/auth/me/permissions") return { data: { message: "ok", data: { permissions: ["ORG_CLASSES_MANAGE"] } } };
    throw new Error(`GET không mong đợi: ${url}`);
  });
  api.request.mockImplementation(async (config: { method: string; url: string }) => {
    if (config.url === "/organizations/org-1/rooms") return { status: 200, data: { message: "ok", data: ROOMS }, headers: {} };
    if (config.url === "/organizations/org-1/branches") return { status: 200, data: { message: "ok", data: BRANCHES }, headers: {} };
    throw new Error(`request không mong đợi: ${config.method} ${config.url}`);
  });
  api.put.mockResolvedValue({ data: { message: "ok", data: SCHEDULE } });
  api.post.mockResolvedValue({ data: { message: "ok", data: SCHEDULE } });
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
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

describe("ClassScheduleForm — phòng học", () => {
  it("lớp cá nhân: ô phòng là chữ tự do, không gọi danh sách phòng", () => {
    setup();
    renderWithProviders(<ClassScheduleForm classId="c1" schedule={null} onClose={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: /Phòng học/ })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Phòng học" })).toBeNull();
    expect(api.request).not.toHaveBeenCalled();
  });

  it("lớp tổ chức: ô phòng là ô chọn từ phòng của tổ chức", async () => {
    setup();
    renderWithProviders(<ClassScheduleForm classId="c1" organizationId="org-1" schedule={null} onClose={vi.fn()} />);
    expect(screen.queryByRole("textbox", { name: /Phòng học/ })).toBeNull();
    const combo = screen.getByRole("combobox", { name: "Phòng học" });
    await waitFor(() => expect(combo.hasAttribute("disabled")).toBe(false));
  });

  it("sửa lịch: tên phòng đang lưu được chọn sẵn; chọn phòng khác thì gửi tên phòng mới", async () => {
    setup();
    const user = userEvent.setup();
    renderWithProviders(<ClassScheduleForm classId="c1" organizationId="org-1" schedule={SCHEDULE as never} onClose={vi.fn()} />);
    const combo = screen.getByRole("combobox", { name: "Phòng học" });
    await waitFor(() => expect(combo.hasAttribute("disabled")).toBe(false));
    await waitFor(() => expect(combo.textContent).toContain("P.101"));

    await user.click(combo);
    await user.click(await screen.findByRole("option", { name: "Cầu Giấy · P.102" }));
    await user.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(api.put.mock.calls[0][1]).toMatchObject({ room: "P.102", day_of_week: 3 });
  });

  it("sửa lịch có phòng nhập tay cũ không khớp phòng nào: không đụng tới ô thì giữ nguyên chuỗi cũ", async () => {
    setup();
    const user = userEvent.setup();
    renderWithProviders(<ClassScheduleForm classId="c1" organizationId="org-1" schedule={{ ...SCHEDULE, room: "Phòng 301" } as never} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Phòng học" }).hasAttribute("disabled")).toBe(false));
    await user.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(api.put.mock.calls[0][1]).toMatchObject({ room: "Phòng 301" });
  });

  it("thêm lịch Chủ nhật gửi day_of_week 0 kèm tên phòng đã chọn", async () => {
    setup();
    const user = userEvent.setup();
    renderWithProviders(<ClassScheduleForm classId="c1" organizationId="org-1" schedule={null} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Phòng học" }).hasAttribute("disabled")).toBe(false));

    await user.click(screen.getByRole("combobox", { name: "Thứ trong tuần" }));
    await user.click(await screen.findByRole("option", { name: "Chủ nhật" }));
    await user.type(screen.getByLabelText("Giờ bắt đầu"), "0700");
    await user.type(screen.getByLabelText("Giờ kết thúc"), "0800");
    await user.type(screen.getByLabelText("Áp dụng từ ngày"), "2026-12-14");
    await user.click(screen.getByRole("combobox", { name: "Phòng học" }));
    await user.click(await screen.findByRole("option", { name: "Cầu Giấy · P.101 · 30 chỗ" }));
    await user.click(screen.getByRole("button", { name: "Thêm lịch" }));

    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post.mock.calls[0][1]).toMatchObject({ day_of_week: 0, room: "P.101", start_time: "07:00", end_time: "08:00" });
  });
});
