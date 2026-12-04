/**
 * GD0 W0a: trang Tổng quan /org chỉ tải và hiện số liệu mà vai có quyền (thành viên: ORG_MEMBERS_MANAGE; lớp:
 * ORG_CLASSES_VIEW/MANAGE). Kế toán không gọi API sẽ trả 403 và thấy trạng thái trống có lời giải thích; lỗi không treo "…".
 */
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import OrgOverviewPage from "./page";
import { useAuthStore } from "@/stores/auth.store";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const ACADEMIC = ["ORG_DASHBOARD_VIEW", "ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE", "ORG_STUDENTS_VIEW"];
const ACCOUNTANT = ["ORG_DASHBOARD_VIEW", "ORG_FINANCE_VIEW", "ORG_PLATFORM_FEE_MANAGE"];

function setup(role: string, perms: string[], opts: { classesFail?: boolean } = {}) {
  useAuthStore.getState().reset();
  useAuthStore.getState().setSessionStatus("authenticated");
  useAuthStore.getState().setActiveRole(role);
  useAuthStore.getState().setActiveOrg({ id: "org-1", name: "Trung tâm ABC" });
  useAuthStore.getState().setActiveUnifiedRole({
    id: `r-${role}`,
    type: "organization",
    role_name: role,
    organization_id: "org-1",
  } as never);
  mockApi.get.mockImplementation(async (url: string, config?: { params?: { status?: string } }) => {
    if (url === "/auth/me/permissions") return envelope({ permissions: perms });
    if (url === "/organizations/org-1") return envelope({ id: "org-1", name: "Trung tâm ABC", description: "" });
    if (url === "/organizations/org-1/members") return envelope({ user_organization_roles: [], total: 0 });
    if (url === "/organizations/org-1/classes") {
      if (opts.classesFail) throw new Error("down");
      const total = config?.params?.status === "active" ? 2 : config?.params?.status === "draft" ? 1 : 3;
      return envelope({ classes: [], total, page: 1, page_size: 20 });
    }
    throw new Error(`GET không mong đợi: ${url}`);
  });
  renderWithProviders(<OrgOverviewPage />);
}

const calledUrls = () => mockApi.get.mock.calls.map((c) => c[0] as string);

beforeEach(() => resetMockApi());

describe("Tổng quan /org theo quyền", () => {
  it("giáo vụ: chỉ thẻ lớp học, không gọi API thành viên", async () => {
    setup("ORG_ACADEMIC", ACADEMIC);
    expect(await screen.findByLabelText("Lớp học: 3")).toBeTruthy();
    expect(screen.getByLabelText("Lớp đang hoạt động: 2")).toBeTruthy();
    expect(screen.queryByText("Thành viên")).toBeNull();
    expect(calledUrls()).not.toContain("/organizations/org-1/members");
  });

  it("kế toán: không gọi API thành viên/lớp, thấy trạng thái trống có lời giải thích", async () => {
    setup("ORG_ACCOUNTANT", ACCOUNTANT);
    expect(await screen.findByText("Chưa có số liệu dành cho vai của bạn")).toBeTruthy();
    expect(screen.queryByText("Lớp học")).toBeNull();
    expect(calledUrls()).not.toContain("/organizations/org-1/members");
    expect(calledUrls()).not.toContain("/organizations/org-1/classes");
  });

  it("chủ tổ chức: đủ 4 thẻ", async () => {
    setup("ORG_OWNER", ["ORG_MEMBERS_MANAGE"]);
    expect(await screen.findByLabelText("Thành viên: 0")).toBeTruthy();
    expect(await screen.findByLabelText("Lớp đang nháp: 1")).toBeTruthy();
  });

  it("API lớp lỗi: thẻ hiện '—' (không tải được), không treo '…'", async () => {
    setup("ORG_ACADEMIC", ACADEMIC, { classesFail: true });
    await waitFor(() => expect(screen.getByLabelText("Lớp học: không tải được").textContent).toBe("—"));
  });
});
