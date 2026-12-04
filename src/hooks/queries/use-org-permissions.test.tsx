/** GD0 W0a: useOrgPermissions / <OrgCan> / useCanUseOrgScope đọc quyền tổ chức từ GET /auth/me/permissions, thất bại đóng. */
import { renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { OrgCan } from "@/components/org/org-can";
import { useAuthStore } from "@/stores/auth.store";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";
import { QueryClientProvider } from "@tanstack/react-query";
import { useOrgPermissions } from "./use-org-permissions";
import { useCanUseOrgScope } from "./use-assignment-manage";

function mockPerms(result: string[] | "pending" | "error") {
  mockApi.get.mockImplementation(async (url: string) => {
    if (url !== "/auth/me/permissions") throw new Error(`GET không mong đợi: ${url}`);
    if (result === "pending") return new Promise(() => {});
    if (result === "error") throw new Error("down");
    return envelope({ permissions: result });
  });
}

function login(role: string, orgId: string | null) {
  useAuthStore.getState().reset();
  useAuthStore.getState().setSessionStatus("authenticated");
  useAuthStore.getState().setActiveRole(role);
  useAuthStore.getState().setActiveOrg(orgId ? { id: orgId, name: "TT" } : null);
}

function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>;
}

beforeEach(() => resetMockApi());

describe("useOrgPermissions", () => {
  it("chỉ giữ quyền tổ chức trong danh sách server trả", async () => {
    login("ORG_ACCOUNTANT", "org-1");
    mockPerms(["COURSES_CREATE", "ORG_FINANCE_VIEW", "REPORTS_VIEW_ORG"]);
    const { result } = renderHook(() => useOrgPermissions(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.permissions).toEqual(["ORG_FINANCE_VIEW", "REPORTS_VIEW_ORG"]);
    expect(result.current.hasAny(["ORG_CLASSES_VIEW", "ORG_FINANCE_VIEW"])).toBe(true);
    expect(result.current.hasAny(["ORG_CLASSES_VIEW"])).toBe(false);
  });

  it("vai không gắn tổ chức: không gọi API, không có quyền", () => {
    login("TEACHER", null);
    mockPerms(["ORG_CLASSES_VIEW"]);
    const { result } = renderHook(() => useOrgPermissions(), { wrapper });
    expect(result.current.status).toBe("none");
    expect(result.current.hasAny(["ORG_CLASSES_VIEW"])).toBe(false);
    expect(mockApi.get).not.toHaveBeenCalled();
  });

  it("đang tải và lỗi: hasAny luôn false", async () => {
    login("ORG_ADMIN", "org-1");
    mockPerms("pending");
    const pending = renderHook(() => useOrgPermissions(), { wrapper });
    expect(pending.result.current.status).toBe("loading");
    expect(pending.result.current.hasAny(["ORG_MEMBERS_MANAGE"])).toBe(false);

    mockPerms("error");
    const failed = renderHook(() => useOrgPermissions(), { wrapper });
    await waitFor(() => expect(failed.result.current.status).toBe("error"), { timeout: 5000 });
    expect(failed.result.current.hasAny(["ORG_MEMBERS_MANAGE"])).toBe(false);
  });
});

describe("<OrgCan>", () => {
  it("hiện khi có một trong các quyền, ẩn (fallback) khi không", async () => {
    login("ORG_ACADEMIC", "org-1");
    mockPerms(["ORG_CLASSES_VIEW"]);
    renderWithProviders(
      <>
        <OrgCan perm={["ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE"]}>XEM LOP</OrgCan>
        <OrgCan perm="ORG_PLATFORM_FEE_MANAGE" fallback={<span>KHONG PHI</span>}>
          DONG PHI
        </OrgCan>
      </>
    );
    expect(await screen.findByText("XEM LOP")).toBeTruthy();
    expect(screen.getByText("KHONG PHI")).toBeTruthy();
    expect(screen.queryByText("DONG PHI")).toBeNull();
  });

  it("đang tải: không hiện", () => {
    login("ORG_OWNER", "org-1");
    mockPerms("pending");
    renderWithProviders(<OrgCan perm="ORG_CLASSES_VIEW">XEM LOP</OrgCan>);
    expect(screen.queryByText("XEM LOP")).toBeNull();
  });
});

describe("useCanUseOrgScope (bài tập toàn tổ chức)", () => {
  function setUnified(role: string, orgId: string | null, roles: object[] = []) {
    login(role, orgId);
    useAuthStore.setState({
      activeUnifiedRole: { id: "r1", type: "organization", role_name: role, organization_id: orgId } as never,
      roles: roles as never,
    });
  }

  it("chủ tổ chức: được, không cần đợi quyền", () => {
    setUnified("ORG_TEACHER", "org-1", [{ id: "r0", type: "organization", role_name: "ORG_OWNER", organization_id: "org-1" }]);
    mockPerms("pending");
    const { result } = renderHook(() => useCanUseOrgScope(), { wrapper });
    expect(result.current).toBe(true);
  });

  it.each([["ORG_ASSIGNMENTS_MANAGE"], ["ORG_CLASSES_VIEW"]])("giữ %s ở tổ chức đang chọn: được", async (perm) => {
    setUnified("ORG_TEACHER", "org-1");
    mockPerms([perm]);
    const { result } = renderHook(() => useCanUseOrgScope(), { wrapper });
    await waitFor(() => expect(result.current).toBe(true));
  });

  it("không quyền / không tổ chức: không được", async () => {
    setUnified("ORG_TEACHER", "org-1");
    mockPerms(["ORG_FINANCE_VIEW"]);
    const { result } = renderHook(() => useCanUseOrgScope(), { wrapper });
    await waitFor(() => expect(mockApi.get).toHaveBeenCalled());
    expect(result.current).toBe(false);

    setUnified("TEACHER", null);
    const none = renderHook(() => useCanUseOrgScope(), { wrapper });
    expect(none.result.current).toBe(false);
  });
});
