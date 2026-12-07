/**
 * Lớp tổ chức: gán giảng viên có chọn vai (giảng viên chính / trợ giảng) và đổi giảng viên chính bằng PUT /classes/:id/teachers/:teacherId.
 * Trước đây web luôn gửi role "primary" nên thêm người thứ hai bị 409 PRIMARY_TEACHER_EXISTS và không có cách đổi người chính.
 */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
const { toastSuccess, toastError } = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError } }));

import { ClassManagePanel } from "./class-manage-panel";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const CLASS_ID = "c1";

const PRIMARY = { id: "tc1", teacher_id: "t1", role: "primary", teacher: { user_name: "gv1", full_name: "Cô Lan" } };
const ASSISTANT = { id: "tc3", teacher_id: "t3", role: "assistant", teacher: { user_name: "gv3", full_name: "Thầy Bình" } };

function serve(opts: { organizationId?: string; teachers: unknown[]; enrollable?: unknown[] }) {
  mockApi.get.mockImplementation((url: string) => {
    if (url === `/classes/${CLASS_ID}`)
      return Promise.resolve(
        envelope({ id: CLASS_ID, name: "Lớp A", status: "active", can_manage: true, can_assign_teachers: true, student_count: 0, organization_id: opts.organizationId })
      );
    if (url === `/classes/${CLASS_ID}/teachers`) return Promise.resolve(envelope({ teachers: opts.teachers, total: opts.teachers.length }));
    if (url === `/classes/${CLASS_ID}/students`) return Promise.resolve(envelope({ students: [], total: 0, page: 1, page_size: 100 }));
    if (url === `/classes/${CLASS_ID}/enrollable-students`) return Promise.resolve(envelope({ students: opts.enrollable ?? [] }));
    if (url === `/classes/${CLASS_ID}/assignable-teachers`)
      return Promise.resolve(envelope({ teachers: [{ id: "t2", user_name: "gv2", full_name: "Thầy Nam" }] }));
    if (url === `/classes/${CLASS_ID}/schedules`) return Promise.resolve(envelope([]));
    if (url === `/classes/${CLASS_ID}/sessions`) return Promise.resolve(envelope({ data: [], total: 0, page: 1, page_size: 20 }));
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
  mockApi.put.mockResolvedValue(envelope({}));
  mockApi.post.mockResolvedValue(envelope({}));
}

beforeEach(() => {
  resetMockApi();
  toastSuccess.mockClear();
  toastError.mockClear();
});

async function openAssignDialog() {
  await userEvent.click(await screen.findByRole("tab", { name: /Giảng viên/ }));
  await userEvent.click(await screen.findByRole("button", { name: "Gán giảng viên" }));
  return screen.findByRole("dialog");
}

describe("ClassManagePanel — vai giảng viên của lớp tổ chức", () => {
  it("lớp đã có giảng viên chính: gán thêm gửi role assistant; mục Giảng viên chính bị khoá", async () => {
    serve({ organizationId: "org-1", teachers: [PRIMARY] });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} orgArea />);
    const dialog = await openAssignDialog();

    const roleBox = within(dialog).getByRole("combobox", { name: "Vai trong lớp" });
    expect(roleBox.textContent).toContain("Trợ giảng");
    expect(within(dialog).getByText(/Lớp đã có giảng viên chính/)).toBeTruthy();
    await userEvent.click(roleBox);
    const primaryOption = await screen.findByRole("option", { name: "Giảng viên chính" });
    expect(primaryOption.getAttribute("aria-disabled")).toBe("true");
    await userEvent.keyboard("{Escape}");

    await userEvent.click(await within(dialog).findByRole("button", { name: "Gán Thầy Nam" }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith(`/classes/${CLASS_ID}/teachers`, { teacher_id: "t2", role: "assistant" }));
  });

  it("lớp tổ chức chưa có giảng viên chính: mặc định gán giảng viên chính, đổi sang trợ giảng được", async () => {
    serve({ organizationId: "org-1", teachers: [] });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} orgArea />);
    const dialog = await openAssignDialog();

    expect(within(dialog).getByRole("combobox", { name: "Vai trong lớp" }).textContent).toContain("Giảng viên chính");
    await userEvent.click(await within(dialog).findByRole("button", { name: "Gán Thầy Nam" }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith(`/classes/${CLASS_ID}/teachers`, { teacher_id: "t2", role: "primary" }));
  });

  it("đặt trợ giảng làm giảng viên chính gọi PUT đổi vai; giảng viên chính không có nút này", async () => {
    serve({ organizationId: "org-1", teachers: [PRIMARY, ASSISTANT] });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} orgArea />);
    await userEvent.click(await screen.findByRole("tab", { name: /Giảng viên/ }));
    expect(screen.queryByRole("button", { name: "Đặt Cô Lan làm giảng viên chính" })).toBeNull();

    await userEvent.click(await screen.findByRole("button", { name: "Đặt Thầy Bình làm giảng viên chính" }));
    await waitFor(() => expect(mockApi.put).toHaveBeenCalledWith(`/classes/${CLASS_ID}/teachers/t3`, { role: "primary" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã đổi giảng viên chính", expect.anything()));
  });

  it("ghi danh lớp tổ chức chưa gắn khoá: danh sách rỗng giải thích chỉ ghi danh được thành viên tổ chức", async () => {
    serve({ organizationId: "org-1", teachers: [PRIMARY], enrollable: [] });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} orgArea />);
    await userEvent.click(await screen.findByRole("button", { name: "Ghi danh học viên" }));
    expect(await screen.findByText(/chỉ ghi danh được thành viên của tổ chức/)).toBeTruthy();
  });

  it("lớp cá nhân: không có nút đổi giảng viên chính, chỉ gán được trợ giảng", async () => {
    serve({ teachers: [PRIMARY, ASSISTANT] });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    const dialog = await openAssignDialog();
    expect(within(dialog).getByText(/Lớp cá nhân giữ người tạo lớp/)).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: /làm giảng viên chính/ })).toBeNull();
  });
});
