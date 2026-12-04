/** QA3-20: id người dùng không tồn tại (404) hiện trạng thái "không tìm thấy" riêng, không phải khối lỗi + "Thử lại". */

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, NotFoundError } from "@/lib/errors";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "does-not-exist" }),
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const mockDetail = vi.fn();
vi.mock("@/hooks/queries/use-admin-users", () => ({
  useAdminUserDetail: () => mockDetail(),
  useAssignUserSystemRole: () => ({ mutate: vi.fn(), isPending: false }),
  useRevokeUserSystemRole: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateUserStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/queries/use-admin", () => ({ useSystemRoles: () => ({ data: [] }) }));
vi.mock("@/hooks/queries/use-org-member-roles", () => ({
  useUserOrgMemberships: () => ({ data: [], isLoading: false, isError: false, error: null }),
}));

import AdminUserDetailPage from "./page";

// Máy dùng chung dễ quá tải khi chạy cả bộ test: nới hạn test và hạn chờ bất đồng bộ (mặc định 5s/1s) để không flake do thời gian.
vi.setConfig({ testTimeout: 20_000 });

describe("/admin/users/[id] — không tìm thấy", () => {
  beforeEach(() => {
    push.mockReset();
  });

  it("404: hiện 'Không tìm thấy người dùng' + nút về danh sách, KHÔNG có nút Thử lại", () => {
    mockDetail.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new NotFoundError("not found"), refetch: vi.fn() });
    render(<AdminUserDetailPage />);

    expect(screen.getByText("Không tìm thấy người dùng")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Thử lại/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Về danh sách người dùng" }));
    expect(push).toHaveBeenCalledWith("/admin/users");
  });

  it("QA6-A06: 400 ERR_INVALID_ID (id sai định dạng, vd 'not-a-uuid') cũng là 'không tìm thấy', không phải khối lỗi + Thử lại", () => {
    mockDetail.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new ApiError(400, "ERR_INVALID_ID", "ID người dùng không hợp lệ"),
      refetch: vi.fn(),
    });
    render(<AdminUserDetailPage />);

    expect(screen.getByText("Không tìm thấy người dùng")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Thử lại/ })).toBeNull();
  });

  it("lỗi khác (500): vẫn là khối lỗi chung có Thử lại", () => {
    mockDetail.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new ApiError(500, "INTERNAL", "boom"),
      refetch: vi.fn(),
    });
    render(<AdminUserDetailPage />);

    expect(screen.queryByText("Không tìm thấy người dùng")).toBeNull();
    expect(screen.getByRole("button", { name: /Thử lại/ })).toBeTruthy();
  });
});
