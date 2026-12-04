/** ORG-1.6: trang /org/branches: cây chi nhánh -> phòng, thêm / sửa / xoá chỉ cho người có ORG_BRANCHES_MANAGE. */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
const state = vi.hoisted(() => ({ granted: [] as string[] }));
vi.mock("@/hooks/queries/use-org-area", () => ({ useActiveOrgId: () => "org-1" }));
vi.mock("@/hooks/queries/use-org-held-permissions", () => ({
  useOrgHeldPermissions: () => ({ status: "ready", has: (...p: string[]) => p.some((x) => state.granted.includes(x)), refetch: vi.fn() }),
}));

import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import OrgBranchesPage from "./page";

const TREE = [
  {
    id: "b1", organization_id: "org-1", name: "Cơ sở 1", address: "1 Lê Lợi", is_active: true,
    rooms: [
      { id: "r1", organization_id: "org-1", branch_id: "b1", name: "P101", capacity: 30, is_active: true },
      { id: "r2", organization_id: "org-1", branch_id: "b1", name: "P102", is_active: false },
    ],
  },
  { id: "b2", organization_id: "org-1", name: "Cơ sở 2", is_active: true, rooms: [] },
];

beforeEach(() => {
  resetMockApi();
  toast.error.mockReset();
  state.granted = ["ORG_BRANCHES_MANAGE"];
  mockApi.get.mockResolvedValue(envelope(TREE));
  mockApi.post.mockResolvedValue(envelope({ id: "new" }));
  mockApi.delete.mockResolvedValue(envelope(null));
});

describe("/org/branches", () => {
  it("liệt kê chi nhánh với phòng, sức chứa và nhãn ngừng hoạt động", async () => {
    renderWithQuery(<OrgBranchesPage />);
    const branch = await screen.findByRole("region", { name: "Chi nhánh Cơ sở 1" });
    expect(within(branch).getByText("1 Lê Lợi")).toBeTruthy();
    expect(within(branch).getByText("P101")).toBeTruthy();
    expect(within(branch).getByText("30 chỗ")).toBeTruthy();
    expect(within(branch).getByText("Ngừng hoạt động")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Chi nhánh Cơ sở 2" })).getByText("Chi nhánh chưa có phòng học.")).toBeTruthy();
    expect(mockApi.get).toHaveBeenCalledWith("/organizations/org-1/branches");
  });

  it("chỉ có quyền xem: không có nút thêm, sửa, xoá", async () => {
    state.granted = ["ORG_CLASSES_VIEW"];
    renderWithQuery(<OrgBranchesPage />);
    await screen.findByRole("region", { name: "Chi nhánh Cơ sở 1" });
    expect(screen.queryByRole("button", { name: /Thêm chi nhánh/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Sửa chi nhánh/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Xoá phòng/ })).toBeNull();
  });

  it("thêm chi nhánh gửi POST với tên đã cắt khoảng trắng", async () => {
    renderWithQuery(<OrgBranchesPage />);
    await screen.findByRole("region", { name: "Chi nhánh Cơ sở 1" });
    await userEvent.click(screen.getByRole("button", { name: /Thêm chi nhánh/ }));
    fireEvent.change(screen.getByLabelText(/Tên chi nhánh/), { target: { value: "  Cơ sở 3  " } });
    await userEvent.click(screen.getByRole("button", { name: "Thêm chi nhánh", hidden: false }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith("/organizations/org-1/branches", { name: "Cơ sở 3", address: undefined }));
  });

  it("thêm phòng vào chi nhánh, sức chứa sai bị chặn", async () => {
    renderWithQuery(<OrgBranchesPage />);
    const branch = await screen.findByRole("region", { name: "Chi nhánh Cơ sở 2" });
    await userEvent.click(within(branch).getByRole("button", { name: /Thêm phòng/ }));
    fireEvent.change(screen.getByLabelText(/Tên phòng/), { target: { value: "P201" } });
    fireEvent.change(screen.getByLabelText("Sức chứa"), { target: { value: "-3" } });
    expect((screen.getByRole("button", { name: "Thêm phòng" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Sức chứa"), { target: { value: "40" } });
    await userEvent.click(screen.getByRole("button", { name: "Thêm phòng" }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith("/organizations/org-1/branches/b2/rooms", { name: "P201", capacity: 40 }));
  });

  it("xoá phòng cần xác nhận; phòng đang dùng (409) hiện lời giải thích của backend", async () => {
    mockApi.delete.mockRejectedValue(Object.assign(new Error("x"), { response: { status: 409, data: { code: "ROOM_IN_USE", message: "Phòng đang được lớp hoặc buổi học sử dụng" } } }));
    renderWithQuery(<OrgBranchesPage />);
    await screen.findByRole("region", { name: "Chi nhánh Cơ sở 1" });
    await userEvent.click(screen.getByRole("button", { name: "Xoá phòng P101" }));
    expect(mockApi.delete).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Xoá phòng" }));
    await waitFor(() => expect(mockApi.delete).toHaveBeenCalledWith("/organizations/org-1/rooms/r1"));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });
});
