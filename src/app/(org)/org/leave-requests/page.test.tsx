/** ORG-2.8: /org/leave-requests: danh sách đơn theo tổ chức, mặc định "Chờ duyệt", lọc theo trạng thái. */
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
vi.mock("@/hooks/queries/use-org-area", () => ({ useActiveOrgId: () => "org-1" }));

import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import OrgLeaveRequestsPage from "./page";

const REQ = (id: string, teacher: string, status = "pending") => ({
  id, teacher_id: `t-${id}`, teacher_name: teacher, session_id: `s-${id}`, class_id: "c1", class_name: "Toán 10A", session_number: 1,
  session_date: "2027-03-02", start_time: "09:00", end_time: "10:00", reason: "Bận", status, created_at: "2027-02-28T03:00:00Z",
});

beforeEach(() => {
  resetMockApi();
  mockApi.get.mockImplementation((url: string, config?: { params?: { status?: string } }) => {
    if (url === "/organizations/org-1/teachers") return Promise.resolve(envelope({ teachers: [] }));
    if (url === "/organizations/org-1/leave-requests") {
      const all = [REQ("1", "Cô Lan"), REQ("2", "Thầy Minh", "approved")];
      const status = config?.params?.status;
      const items = status ? all.filter((r) => r.status === status) : all;
      return Promise.resolve(envelope({ items, total: items.length, page: 1, page_size: 50 }));
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
});

describe("/org/leave-requests", () => {
  it("mặc định chỉ gọi đơn chờ duyệt của đúng tổ chức", async () => {
    renderWithQuery(<OrgLeaveRequestsPage />);
    expect(await screen.findByText(/Cô Lan · Toán 10A/)).toBeTruthy();
    expect(screen.queryByText(/Thầy Minh/)).toBeNull();
    expect(mockApi.get).toHaveBeenCalledWith("/organizations/org-1/leave-requests", { params: { status: "pending", page_size: 50 } });
  });

  it("chọn 'Tất cả' bỏ bộ lọc trạng thái", async () => {
    renderWithQuery(<OrgLeaveRequestsPage />);
    await screen.findByText(/Cô Lan · Toán 10A/);
    await userEvent.click(screen.getByRole("combobox", { name: "Trạng thái" }));
    await userEvent.click(screen.getByRole("option", { name: "Tất cả" }));
    expect(await screen.findByText(/Thầy Minh · Toán 10A/)).toBeTruthy();
    await waitFor(() => expect(mockApi.get).toHaveBeenCalledWith("/organizations/org-1/leave-requests", { params: { page_size: 50 } }));
  });

  it("không có đơn: báo trống", async () => {
    mockApi.get.mockImplementation((url: string) =>
      Promise.resolve(envelope(url.endsWith("/teachers") ? { teachers: [] } : { items: [], total: 0, page: 1, page_size: 50 })),
    );
    renderWithQuery(<OrgLeaveRequestsPage />);
    expect(await screen.findByText("Không có đơn nào đang chờ duyệt.")).toBeTruthy();
  });
});
