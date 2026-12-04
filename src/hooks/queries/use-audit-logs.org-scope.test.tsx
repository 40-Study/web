/**
 * GD0 W0b: hook nhật ký nhận `scope`. Mặc định vẫn là quản trị (GET /admin/audit-logs, khoá cache cũ); scope tổ chức gọi
 * GET /organizations/:id/audit-logs với khoá riêng theo tổ chức, và không gọi khi chưa có tổ chức đang chọn.
 */

import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { auditLogKeys, orgAuditLogKeys, useAuditLogActions, useAuditLogs } from "./use-audit-logs";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { createTestQueryClient } from "@/test/utils";

const LIST = { items: [], total: 0, page: 1, page_size: 20 };

function setup() {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

describe("useAuditLogs / useAuditLogActions theo scope", () => {
  beforeEach(() => {
    resetMockApi();
    mockApi.get.mockImplementation(async (url: string) =>
      url.endsWith("/actions") ? envelope(["org_role.create"]) : envelope(LIST)
    );
  });

  it("mặc định: endpoint và khoá cache quản trị như cũ", async () => {
    const { queryClient, wrapper } = setup();
    const params = { page: 1, page_size: 20, action: "user.lock", actor_id: "" };
    const { result } = renderHook(() => useAuditLogs(params), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockApi.get).toHaveBeenCalledWith("/admin/audit-logs", {
      params: { page: 1, page_size: 20, action: "user.lock" },
    });
    expect(queryClient.getQueryData(auditLogKeys.list(params))).toEqual(LIST);
  });

  it("scope tổ chức: GET /organizations/:id/audit-logs (+ /actions), khoá riêng theo tổ chức", async () => {
    const { queryClient, wrapper } = setup();
    const scope = { kind: "org" as const, orgId: "org-1" };
    const params = { page: 2, page_size: 20, from: "2026-12-01" };
    const { result } = renderHook(
      () => ({ list: useAuditLogs(params, { scope }), actions: useAuditLogActions(scope) }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.list.isSuccess && result.current.actions.isSuccess).toBe(true));
    expect(mockApi.get).toHaveBeenCalledWith("/organizations/org-1/audit-logs", {
      params: { page: 2, page_size: 20, from: "2026-12-01" },
    });
    expect(mockApi.get).toHaveBeenCalledWith("/organizations/org-1/audit-logs/actions");
    expect(queryClient.getQueryData(orgAuditLogKeys.list("org-1", params))).toEqual(LIST);
    expect(queryClient.getQueryData(auditLogKeys.list(params))).toBeUndefined();
  });

  it("scope tổ chức mà chưa có tổ chức đang chọn: không gọi API", async () => {
    const { wrapper } = setup();
    const scope = { kind: "org" as const, orgId: "" };
    const { result } = renderHook(
      () => ({ list: useAuditLogs({ page: 1 }, { scope }), actions: useAuditLogActions(scope) }),
      { wrapper }
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.current.list.fetchStatus).toBe("idle");
    expect(result.current.actions.fetchStatus).toBe("idle");
    expect(mockApi.get).not.toHaveBeenCalled();
  });
});
