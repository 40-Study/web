/** GD0 W0a: useOrgPermissions / <OrgCan> / useCanUseOrgScope đọc quyền tổ chức từ GET /auth/me/permissions, thất bại đóng. */
import { act, renderHook, screen, waitFor } from "@testing-library/react";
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
import { useActiveOrgRole, useOrgPermissions } from "./use-org-permissions";
import { useCanUseOrgScope } from "./use-assignment-manage";

function mockPerms(result: string[] | "pending" | "error") {
  mockApi.get.mockImplementation(async (url: string) => {
    if (url !== "/auth/me/permissions") throw new Error(`GET không mong đợi: ${url}`);
    if (result === "pending") return new Promise(() => {});
    if (result === "error") throw new Error("down");
    return envelope({ permissions: result });
  });
}

function login(role: string, orgId: string | null, type: "system" | "organization" = orgId ? "organization" : "system") {
  useAuthStore.getState().reset();
  useAuthStore.getState().setSessionStatus("authenticated");
  useAuthStore.getState().setActiveRole(role);
  useAuthStore.getState().setActiveOrg(orgId ? { id: orgId, name: "TT" } : null);
  useAuthStore.getState().setActiveUnifiedRole({ id: `r-${role}`, type, role_name: role, organization_id: orgId } as never);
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
    await waitFor(() => expect(failed.result.current.status).toBe("error"));
    expect(failed.result.current.hasAny(["ORG_MEMBERS_MANAGE"])).toBe(false);
  });
});

describe("useActiveOrgRole", () => {
  it("org role ORG_OWNER của đúng tổ chức đang chọn: là chủ", () => {
    login("ORG_OWNER", "org-1");
    const { result } = renderHook(() => useActiveOrgRole(), { wrapper });
    expect(result.current).toMatchObject({ orgId: "org-1", isOrgRole: true, isWorkingRole: true, isOwner: true });
  });

  it("system role ORG_OWNER (không có org role): không phải chủ, không phải vai làm việc", () => {
    login("ORG_OWNER", "org-1", "system");
    const { result } = renderHook(() => useActiveOrgRole(), { wrapper });
    expect(result.current).toMatchObject({ isOrgRole: false, isWorkingRole: false, isOwner: false });
  });

  it("org role ORG_OWNER nhưng tổ chức đang chọn khác: không phải chủ", () => {
    login("ORG_OWNER", "org-1");
    useAuthStore.getState().setActiveOrg({ id: "org-2", name: "Khác" });
    const { result } = renderHook(() => useActiveOrgRole(), { wrapper });
    expect(result.current.isOwner).toBe(false);
  });

  it("khoá cache quyền theo phân công vai đang dùng (activeUnifiedRole)", async () => {
    login("ORG_ADMIN", "org-1");
    mockPerms(["ORG_MEMBERS_MANAGE"]);
    const client = createTestQueryClient();
    const w = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useOrgPermissions(), { wrapper: w });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(client.getQueryCache().find({ queryKey: ["auth", "org-permissions", "", "r-ORG_ADMIN", "org-1"] })).toBeTruthy();
  });

  it("tải lại lỗi sau khi đã có quyền: vẫn ready với tập quyền cũ", async () => {
    login("ORG_ADMIN", "org-1");
    mockPerms(["ORG_MEMBERS_MANAGE"]);
    const client = createTestQueryClient();
    const w = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useOrgPermissions(), { wrapper: w });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    mockPerms("error");
    await act(async () => {
      await client.refetchQueries({ queryKey: ["auth", "org-permissions"] });
    });
    expect(result.current.status).toBe("ready");
    expect(result.current.hasAny(["ORG_MEMBERS_MANAGE"])).toBe(true);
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

  it("đang tải: không hiện, hiện fallback", () => {
    login("ORG_OWNER", "org-1");
    mockPerms("pending");
    renderWithProviders(
      <OrgCan perm="ORG_CLASSES_VIEW" fallback={<span>CHUA BIET</span>}>
        XEM LOP
      </OrgCan>
    );
    expect(screen.queryByText("XEM LOP")).toBeNull();
    expect(screen.getByText("CHUA BIET")).toBeTruthy();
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
