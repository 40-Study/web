/**
 * GD0 W0a: gán/gỡ vai Chủ tổ chức qua API thành viên chỉ quản trị hệ thống được. Khu /org (canManageOwnerRole=false) ẩn
 * ORG_OWNER khỏi ô chọn vai và khỏi thao tác gỡ/đổi trên chủ tổ chức; lỗi 403 USE_OWNERSHIP_TRANSFER / 409 LAST_ORG_OWNER
 * hiện câu tiếng Việt. Khu /admin (mặc định) giữ nguyên.
 */

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ApiError, ForbiddenError } from "@/lib/errors";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import { OrgMembersPanel } from "./org-members-panel";

const ORG = "org-1";
const row = (id: string, userId: string, name: string, roleId: string, roleName: string) => ({
  id,
  user_id: userId,
  role_id: roleId,
  status: "active",
  user: { id: userId, user_name: name, full_name: name, email: `${userId}@demo.com` },
  role: { id: roleId, name: roleName },
});
const ROWS = [
  row("a1", "owner", "Chủ Một", "r-owner", "ORG_OWNER"),
  row("a2", "t2", "Giáo viên Hai", "r-teacher", "ORG_TEACHER"),
];
const ROLES = [
  { id: "r-owner", name: "ORG_OWNER", organization_id: ORG, status: "active" },
  { id: "r-admin", name: "ORG_ADMIN", organization_id: ORG, status: "active" },
  { id: "r-teacher", name: "ORG_TEACHER", organization_id: ORG, status: "active" },
];

beforeEach(() => {
  resetMockApi();
  mockApi.get.mockImplementation(async (url: string) => {
    if (url === `/organizations/${ORG}/members`) return envelope({ user_organization_roles: ROWS, total: 2 });
    if (url === "/org-roles") return envelope({ roles: ROLES, total: 3, page: 1, page_size: 100 });
    throw new Error(`GET không mong đợi: ${url}`);
  });
  mockApi.post.mockResolvedValue(envelope(null));
  mockApi.delete.mockResolvedValue({ data: { message: "ok" } });
});

async function renderPanel(canManageOwnerRole?: boolean) {
  renderWithProviders(<OrgMembersPanel orgId={ORG} canAddMember={false} canManageOwnerRole={canManageOwnerRole} />);
  await screen.findByText("Giáo viên Hai");
}

async function openAddRole(name: string) {
  const r = screen.getByText(name).closest("li") as HTMLElement;
  fireEvent.click(within(r).getByRole("button", { name: "Thêm vai trò" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByLabelText("Vai trò"));
  return dialog;
}

const optionLabels = () => screen.getAllByRole("option").map((o) => o.textContent);

describe("OrgMembersPanel — khoá vai Chủ tổ chức (GD0)", () => {
  it("khu /org: ô chọn vai không có Chủ tổ chức", async () => {
    await renderPanel(false);
    await openAddRole("Giáo viên Hai");
    await screen.findByRole("option", { name: "Quản trị tổ chức" });
    expect(optionLabels()).toEqual(["Quản trị tổ chức"]);
  });

  it("khu /org: không có nút gỡ vai Chủ tổ chức, khoá đổi vai và gỡ người đang là chủ", async () => {
    await renderPanel(false);
    expect(screen.queryByRole("button", { name: "Gỡ vai trò Chủ tổ chức của Chủ Một" })).toBeNull();
    const ownerRow = screen.getByText("Chủ Một").closest("li") as HTMLElement;
    const change = within(ownerRow).getByRole("button", { name: "Đổi vai trò" }) as HTMLButtonElement;
    expect(change.disabled).toBe(true);
    expect(change.title).toMatch(/chuyển quyền sở hữu/);
    expect((within(ownerRow).getByRole("button", { name: /Gỡ Chủ Một khỏi tổ chức/ }) as HTMLButtonElement).disabled).toBe(true);
    // Người không phải chủ vẫn thao tác bình thường.
    expect(screen.getByRole("button", { name: "Gỡ vai trò Giảng viên của Giáo viên Hai" })).toBeTruthy();
  });

  it("khu /admin (mặc định): quản trị hệ thống vẫn gán và gỡ được vai Chủ tổ chức", async () => {
    await renderPanel();
    expect(screen.getByRole("button", { name: "Gỡ vai trò Chủ tổ chức của Chủ Một" })).toBeTruthy();
    await openAddRole("Giáo viên Hai");
    await screen.findByRole("option", { name: "Chủ tổ chức" });
    expect(optionLabels()).toEqual(["Chủ tổ chức", "Quản trị tổ chức"]);
  });

  it("403 USE_OWNERSHIP_TRANSFER: hiện câu tiếng Việt trong hộp thoại", async () => {
    mockApi.post.mockRejectedValue(new ForbiddenError("use ownership transfer", "USE_OWNERSHIP_TRANSFER"));
    await renderPanel();
    const dialog = await openAddRole("Giáo viên Hai");
    fireEvent.click(await screen.findByRole("option", { name: "Chủ tổ chức" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm vai trò" }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/chuyển quyền sở hữu/);
  });

  it("409 LAST_ORG_OWNER khi gỡ: hiện câu tiếng Việt trong hộp xác nhận", async () => {
    mockApi.delete.mockRejectedValue(new ApiError(409, "LAST_ORG_OWNER", "cannot remove the last owner"));
    await renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Gỡ vai trò Chủ tổ chức của Chủ Một" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Gỡ" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("alert").textContent).toMatch(/ít nhất một Chủ tổ chức/)
    );
  });
});
