/**
 * ORG-1.5: "Tạo lớp" ở /org/classes dùng form tạo lớp của giảng viên với tổ chức cố định; giảng viên phụ trách (nếu chọn) được gán
 * sau khi tạo lớp.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
vi.mock("@/hooks/queries/use-auth", () => ({ useMyRoles: () => ({ data: undefined }) }));
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { id: "me" } }),
}));

const state = vi.hoisted(() => ({
  courses: { data: undefined as unknown, isPending: false, isError: false },
  members: { data: undefined as unknown },
}));
vi.mock("@/hooks/queries/use-courses", () => ({ useMyCourses: () => state.courses }));
vi.mock("@/hooks/queries/use-org-area", () => ({
  orgAreaKeys: { all: ["org-area"] },
  useOrgMembers: () => state.members,
}));

import { mockApi, resetMockApi } from "@/test/mock-api";
import { OrgClassCreateDialog } from "./org-class-create-dialog";

const COHORT = { id: "course-1", title: "Toán 10", delivery_mode: "cohort" };
const SELF_PACED = { id: "course-2", title: "Tự học Python", delivery_mode: "self_paced" };
const member = (user_id: string, name: string, roles: string[]) => ({ user_id, name, email: "", roles, assignments: [] });

function renderDialog() {
  return renderWithQuery(<OrgClassCreateDialog open onOpenChange={vi.fn()} orgId="org-1" />);
}

async function pickCourse(title: RegExp) {
  await userEvent.click(screen.getByRole("combobox", { name: /Khoá học/ }));
  await userEvent.click(screen.getByRole("option", { name: title }));
}

beforeEach(() => {
  resetMockApi();
  push.mockReset();
  toast.error.mockReset();
  state.courses = { data: [COHORT, SELF_PACED], isPending: false, isError: false };
  state.members = { data: [] };
  mockApi.post.mockResolvedValue({ data: { data: { id: "class-1", name: "Lớp A" } } });
  mockApi.put.mockResolvedValue({ data: { data: {} } });
});

describe("OrgClassCreateDialog", () => {
  it("chỉ mời chọn khoá học theo lớp; chưa chọn khoá thì chưa có form", async () => {
    renderDialog();
    expect(screen.queryByPlaceholderText("VD: Lớp A - K67")).toBeNull();
    await userEvent.click(screen.getByRole("combobox", { name: /Khoá học/ }));
    expect(screen.getByRole("option", { name: /Toán 10/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Tự học Python/ })).toBeNull();
  });

  it("tạo lớp gửi organization_id của tổ chức đang chọn, không có ô chọn tổ chức, rồi mở trang lớp", async () => {
    renderDialog();
    await pickCourse(/Toán 10/);
    expect(screen.queryByLabelText("Tổ chức")).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("VD: Lớp A - K67"), { target: { value: "Lớp A" } });
    fireEvent.click(screen.getByRole("button", { name: /^Tạo lớp$/ }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/org/classes/class-1"));
    expect(mockApi.post).toHaveBeenCalledTimes(1);
    expect(mockApi.post.mock.calls[0][0]).toBe("/courses/course-1/classes");
    expect(mockApi.post.mock.calls[0][1]).toMatchObject({ name: "Lớp A", organization_id: "org-1" });
  });

  it("chọn giảng viên phụ trách: gán trợ giảng rồi nâng lên giảng viên chính; không liệt kê chính mình hay người không phải giảng viên", async () => {
    state.members = { data: [member("me", "Tôi", ["ORG_TEACHER"]), member("t-2", "Cô Lan", ["ORG_TEACHER"]), member("s-1", "Học viên", ["ORG_STUDENT"])] };
    renderDialog();
    await pickCourse(/Toán 10/);
    await userEvent.click(screen.getByRole("combobox", { name: /Giảng viên phụ trách/ }));
    expect(screen.queryByRole("option", { name: "Học viên" })).toBeNull();
    expect(screen.getAllByRole("option")).toHaveLength(2); // "Tôi (người tạo lớp)" + Cô Lan
    await userEvent.click(screen.getByRole("option", { name: "Cô Lan" }));
    fireEvent.change(screen.getByPlaceholderText("VD: Lớp A - K67"), { target: { value: "Lớp A" } });
    fireEvent.click(screen.getByRole("button", { name: /^Tạo lớp$/ }));

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(mockApi.post).toHaveBeenCalledWith("/classes/class-1/teachers", { teacher_id: "t-2", role: "assistant" });
    expect(mockApi.put).toHaveBeenCalledWith("/classes/class-1/teachers/t-2", { role: "primary" });
  });

  it("gán giảng viên lỗi: báo lỗi nhưng lớp đã tạo vẫn mở trang lớp", async () => {
    state.members = { data: [member("t-2", "Cô Lan", ["ORG_TEACHER"])] };
    mockApi.post.mockImplementation((url: string) =>
      url.endsWith("/teachers") ? Promise.reject(new Error("boom")) : Promise.resolve({ data: { data: { id: "class-1", name: "Lớp A" } } }),
    );
    renderDialog();
    await pickCourse(/Toán 10/);
    await userEvent.click(screen.getByRole("combobox", { name: /Giảng viên phụ trách/ }));
    await userEvent.click(screen.getByRole("option", { name: "Cô Lan" }));
    fireEvent.change(screen.getByPlaceholderText("VD: Lớp A - K67"), { target: { value: "Lớp A" } });
    fireEvent.click(screen.getByRole("button", { name: /^Tạo lớp$/ }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/org/classes/class-1"));
    expect(toast.error).toHaveBeenCalled();
    expect(mockApi.put).not.toHaveBeenCalled();
  });

  it("không có khoá học theo lớp: nói rõ cần tạo khoá trước", () => {
    state.courses = { data: [SELF_PACED], isPending: false, isError: false };
    renderDialog();
    expect(screen.getByText(/chưa có khoá học theo lớp nào/i)).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: /Khoá học/ })).toBeNull();
  });

  it("không tải được khoá học: báo lỗi", () => {
    state.courses = { data: undefined, isPending: false, isError: true };
    renderDialog();
    expect(screen.getByRole("alert").textContent).toContain("Không tải được danh sách khoá học");
  });
});
