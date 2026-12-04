/**
 * GD0 W0b: /org/audit-logs — nhật ký của tổ chức đang chọn, dùng chung bảng với /admin/audit-logs nhưng gọi
 * GET /organizations/:organization_id/audit-logs. Cổng trang theo ORG_AUDIT_VIEW (useOrgPermissions, GET /auth/me/permissions), dòng bị che
 * (người ngoài tổ chức: email rỗng, IP null, mất tên đối tượng) vẫn hiện gọn, lỗi 400/403 thành câu tiếng Việt.
 */

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/org/audit-logs",
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
let activeOrgId = "org-1";
vi.mock("@/hooks/queries/use-org-area", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/queries/use-org-area")>()),
  useActiveOrgId: () => activeOrgId,
}));

import OrgAuditLogsPage from "./page";
import { ApiError, ForbiddenError } from "@/lib/errors";
import type { AuditLogItem } from "@/services/audit-log.service";
import { useAuthStore } from "@/stores/auth.store";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import {
  ORG_AUDIT_BAD_FILTER_MESSAGE,
  ORG_AUDIT_FORBIDDEN_MESSAGE,
  ORG_AUDIT_INVALID_ORG_MESSAGE,
} from "./_lib/org-audit-errors";

const LIST_URL = "/organizations/org-1/audit-logs";
const ACTIONS_URL = "/organizations/org-1/audit-logs/actions";
const ORG2_LIST_URL = "/organizations/org-2/audit-logs";

function log(overrides: Partial<AuditLogItem>): AuditLogItem {
  return {
    id: "l1",
    created_at: "2026-12-04T03:00:00Z",
    actor: { id: "a1", name: "Nguyễn Chủ", email: "chu@org.test" },
    action: "org_role.create",
    target_type: "org_role",
    target_id: "r-1",
    status_code: 201,
    ip: "203.0.113.7",
    metadata: { target_name: "Trợ giảng" },
    ...overrides,
  };
}

// Người thực hiện ngoài tổ chức (quản trị hệ thống) bị che phía server; đối tượng là người ngoài tổ chức mất tên.
const MASKED = log({
  id: "l2",
  actor: { id: "a-sys", name: "Quản trị hệ thống", email: "" },
  action: "user.org_role_assign",
  target_type: "user",
  target_id: "u-out",
  ip: null,
  metadata: { organization_name: "Trung tâm A", role_name: "Trợ giảng" },
});

function mockGets(
  opts: { permissions?: string[]; items?: AuditLogItem[]; total?: number; listError?: unknown } = {}
) {
  mockApi.get.mockImplementation(async (url: string, config?: { params?: Record<string, unknown> }) => {
    if (url === "/auth/me/permissions")
      return envelope({ permissions: opts.permissions ?? ["ORG_AUDIT_VIEW", "ORG_ROLES_MANAGE"] });
    if (url === ACTIONS_URL) return envelope(["org_role.create", "user.org_role_assign"]);
    if (url === ORG2_LIST_URL)
      return envelope({ items: [log({ id: "o2", actor: { id: "a2", name: "Trần Hai", email: "hai@org2.test" } })], total: 1, page: 1, page_size: 20 });
    if (url === "/organizations/org-2/audit-logs/actions") return envelope([]);
    if (url === LIST_URL) {
      if (opts.listError) throw opts.listError;
      const items = opts.items ?? [log({}), MASKED];
      return envelope({
        items,
        total: opts.total ?? items.length,
        page: Number(config?.params?.page ?? 1),
        page_size: 20,
      });
    }
    throw new Error(`GET không mong đợi: ${url}`);
  });
}

// useOrgPermissions đọc tổ chức từ vai đang dùng: đổi tổ chức trên app là đổi sang org role của tổ chức đó.
const orgRole = (orgId: string) => ({
  id: `ur-${orgId}`,
  type: "organization" as const,
  role_name: "ORG_ADMIN",
  organization_id: orgId,
  display_name: "Quản trị tổ chức",
});

const listCalls = () => mockApi.get.mock.calls.filter(([url]) => url === LIST_URL);

describe("/org/audit-logs", () => {
  beforeEach(() => {
    resetMockApi();
    replace.mockClear();
    search = "";
    activeOrgId = "org-1";
    useAuthStore.setState({
      sessionStatus: "authenticated",
      isAuthenticated: true,
      user: { id: "u-1" } as never,
      activeUnifiedRole: orgRole("org-1"),
    });
  });

  it("cổng trang: có ORG_AUDIT_VIEW thì hiện bảng nhật ký của tổ chức, không gọi endpoint quản trị", async () => {
    mockGets();
    renderWithProviders(<OrgAuditLogsPage />);
    expect(await screen.findByRole("heading", { name: "Nhật ký hoạt động" })).toBeTruthy();
    const row = (await screen.findByText("Nguyễn Chủ")).closest("tr")!;
    expect(within(row).getByText("chu@org.test")).toBeTruthy();
    expect(within(row).getByText("Tạo vai trò tổ chức")).toBeTruthy();
    expect(within(row).getByText("Vai trò tổ chức: Trợ giảng")).toBeTruthy();
    expect(within(row).getByText("203.0.113.7")).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(
      expect.arrayContaining(["Thời gian", "Người thao tác", "Hành động", "Đối tượng", "Kết quả", "IP"])
    );
    expect(mockApi.get.mock.calls.some(([url]) => String(url).startsWith("/admin/"))).toBe(false);
    expect(listCalls()[0]?.[1]).toEqual({ params: { page: 1, page_size: 20 } });
  });

  it("dòng bị che: tên 'Quản trị hệ thống', không có dòng email trống, IP là '—', đối tượng rơi về ID", async () => {
    mockGets();
    renderWithProviders(<OrgAuditLogsPage />);
    const row = (await screen.findByText("Quản trị hệ thống")).closest("tr")!;
    const actorCell = within(row).getByText("Quản trị hệ thống").parentElement!;
    expect(actorCell.querySelectorAll("p")).toHaveLength(1);
    expect(within(row).getByText("—")).toBeTruthy();
    expect(within(row).getByText("Người dùng: Người ngoài tổ chức")).toBeTruthy();
    expect(within(row).queryByText(/u-out/)).toBeNull();
    expect(within(row).getByText(/^Tổ chức Trung tâm A · Vai trò /)).toBeTruthy();
  });

  it("cổng trang: không có ORG_AUDIT_VIEW thì chặn và không tải nhật ký", async () => {
    mockGets({ permissions: ["ORG_ROLES_MANAGE"] });
    renderWithProviders(<OrgAuditLogsPage />);
    expect(await screen.findByText("Bạn không có quyền xem nhật ký hoạt động")).toBeTruthy();
    expect(screen.queryByText(/ORG_AUDIT_VIEW/)).toBeNull(); // không lộ mã quyền thô cho người dùng
    expect(screen.getByRole("link", { name: "Về trang tổng quan" }).getAttribute("href")).toBe("/org");
    expect(listCalls()).toHaveLength(0);
    expect(mockApi.get.mock.calls.some(([url]) => url === ACTIONS_URL)).toBe(false);
  });

  it("cổng trang: phiên đang kiểm thì hiện khung tải (role=status), chưa gọi API và không báo thiếu quyền", async () => {
    mockGets();
    useAuthStore.setState({ sessionStatus: "checking" });
    renderWithProviders(<OrgAuditLogsPage />);
    expect(screen.getByRole("status").textContent).toContain("Đang kiểm tra quyền");
    expect(screen.queryByText("Bạn không có quyền xem nhật ký hoạt động")).toBeNull();
    expect(mockApi.get).not.toHaveBeenCalled();
  });

  it("cổng trang: lỗi tải quyền thì không mở trang (thất bại đóng)", async () => {
    mockApi.get.mockRejectedValue(new ApiError(500, "UNKNOWN", "boom"));
    renderWithProviders(<OrgAuditLogsPage />);
    expect(await screen.findByRole("button", { name: /thử lại/i })).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(listCalls()).toHaveLength(0);
  });

  it("bộ lọc trên URL đi kèm endpoint tổ chức: action, actor_id, from, to, page", async () => {
    search = "action=org_role.create&actor_id=3f2a9c1e-7b4d-4e0a-9d51-0c8f6a2b1e34&from=2026-12-01&to=2026-12-04&page=2";
    mockGets({ total: 45 });
    renderWithProviders(<OrgAuditLogsPage />);
    await screen.findByText("Nguyễn Chủ");
    expect(listCalls()[0]?.[1]).toEqual({
      params: {
        page: 2,
        page_size: 20,
        action: "org_role.create",
        actor_id: "3f2a9c1e-7b4d-4e0a-9d51-0c8f6a2b1e34",
        from: "2026-12-01",
        to: "2026-12-04",
      },
    });
  });

  it("phân trang và lọc ngày ghi lên URL của /org/audit-logs", async () => {
    mockGets({ total: 45 });
    renderWithProviders(<OrgAuditLogsPage />);
    expect(await screen.findByText(/Trang 1\/3/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sau" }));
    expect(replace).toHaveBeenLastCalledWith("/org/audit-logs?page=2", { scroll: false });
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-12-01" } });
    expect(replace).toHaveBeenLastCalledWith("/org/audit-logs?from=2026-12-01", { scroll: false });
  });

  it("chỉ một thẻ trên màn: khối bộ lọc không phải thẻ, bảng là thẻ duy nhất", async () => {
    mockGets();
    const { container } = renderWithProviders(<OrgAuditLogsPage />);
    await screen.findByText("Nguyễn Chủ");
    expect(container.querySelectorAll(".shadow-card")).toHaveLength(1);
  });

  it("403 từ API nhật ký thành câu tiếng Việt", async () => {
    mockGets({ listError: new ForbiddenError("Insufficient permissions", "FORBIDDEN") });
    renderWithProviders(<OrgAuditLogsPage />);
    expect(await screen.findByText(ORG_AUDIT_FORBIDDEN_MESSAGE)).toBeTruthy();
  });

  it("400 INVALID_FILTER thành câu tiếng Việt về bộ lọc", async () => {
    mockGets({ listError: new ApiError(400, "INVALID_FILTER", "invalid filter") });
    renderWithProviders(<OrgAuditLogsPage />);
    await waitFor(() => expect(screen.getByText(ORG_AUDIT_BAD_FILTER_MESSAGE)).toBeTruthy());
  });
  it("cờ actor_masked/target_masked (B0d, tuỳ chọn): bỏ email, IP '—', đối tượng 'Người ngoài tổ chức' dù còn tên", async () => {
    mockGets({
      items: [
        log({
          id: "l3",
          actor: { id: "a3", name: "Quản trị hệ thống", email: "lo@sys.test" },
          ip: "198.51.100.1",
          actor_masked: true,
          target_type: "user",
          target_id: "u-x",
          metadata: { target_name: "Tên lọt" },
          target_masked: true,
        }),
      ],
    });
    renderWithProviders(<OrgAuditLogsPage />);
    const row = (await screen.findByText("Quản trị hệ thống")).closest("tr")!;
    expect(within(row).queryByText("lo@sys.test")).toBeNull();
    expect(within(row).queryByText("198.51.100.1")).toBeNull();
    expect(within(row).getByText("Người dùng: Người ngoài tổ chức")).toBeTruthy();
  });

  it("chưa chọn tổ chức: báo chọn tổ chức (không phải thiếu quyền), không gọi API", async () => {
    activeOrgId = "";
    useAuthStore.setState({ activeUnifiedRole: null });
    mockGets();
    renderWithProviders(<OrgAuditLogsPage />);
    expect(screen.getByText("Hãy chọn tổ chức để xem nhật ký")).toBeTruthy();
    expect(screen.queryByText("Bạn không có quyền xem nhật ký hoạt động")).toBeNull();
    expect(mockApi.get).not.toHaveBeenCalled();
  });

  it("đổi tổ chức: xoá bộ lọc trên URL, kiểm lại quyền, gọi endpoint tổ chức mới, bỏ dữ liệu cũ", async () => {
    search = "action=org_role.create";
    mockGets();
    const view = renderWithProviders(<OrgAuditLogsPage />);
    await screen.findByText("Nguyễn Chủ");
    expect(replace).not.toHaveBeenCalled(); // lần đầu giữ bộ lọc của link chia sẻ
    const permissionCalls = () => mockApi.get.mock.calls.filter(([url]) => url === "/auth/me/permissions").length;
    expect(permissionCalls()).toBe(1);

    activeOrgId = "org-2";
    search = "";
    act(() => useAuthStore.setState({ activeUnifiedRole: orgRole("org-2") }));
    view.rerender(<OrgAuditLogsPage />);
    expect(replace).toHaveBeenCalledWith("/org/audit-logs", { scroll: false });
    expect(await screen.findByText("Trần Hai")).toBeTruthy();
    expect(screen.queryByText("Nguyễn Chủ")).toBeNull();
    expect(permissionCalls()).toBe(2);
    expect(mockApi.get.mock.calls.find(([url]) => url === ORG2_LIST_URL)?.[1]).toEqual({
      params: { page: 1, page_size: 20 },
    });
  });

  it("400 INVALID_ORGANIZATION_ID thành câu tiếng Việt về tổ chức", async () => {
    mockGets({ listError: new ApiError(400, "INVALID_ORGANIZATION_ID", "organization_id không hợp lệ") });
    renderWithProviders(<OrgAuditLogsPage />);
    expect(await screen.findByText(ORG_AUDIT_INVALID_ORG_MESSAGE)).toBeTruthy();
  });

  it("trạng thái rỗng nói rõ nhật ký ghi những gì và từ khi nào", async () => {
    mockGets({ items: [] });
    renderWithProviders(<OrgAuditLogsPage />);
    expect(await screen.findByText(/hồ sơ tổ chức, vai trò và vai trò của thành viên kể từ khi tính năng ra mắt/)).toBeTruthy();
  });
});
