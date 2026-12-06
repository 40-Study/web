/** Tổng quan /org: số liệu chưa về thì hiện khung chờ (không phải ký tự "…"), có số rồi mới hiện số. */
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import OrgOverviewPage from "./page";
import { useAuthStore } from "@/stores/auth.store";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

function setup(get: (url: string) => Promise<unknown>) {
  useAuthStore.getState().reset();
  useAuthStore.getState().setSessionStatus("authenticated");
  useAuthStore.getState().setActiveRole("ORG_OWNER");
  useAuthStore.getState().setActiveOrg({ id: "org-1", name: "Trung tâm ABC" });
  useAuthStore.getState().setActiveUnifiedRole({
    id: "r-owner",
    type: "organization",
    role_name: "ORG_OWNER",
    organization_id: "org-1",
  } as never);
  mockApi.get.mockImplementation(get as never);
  renderWithProviders(<OrgOverviewPage />);
}

beforeEach(() => resetMockApi());

describe("Tổng quan /org — đang tải", () => {
  it("thông tin tổ chức chưa về: khung chờ thẻ số liệu, chưa có thẻ nào", () => {
    setup((url) => {
      if (url === "/auth/me/permissions") return Promise.resolve(envelope({ permissions: ["ORG_MEMBERS_MANAGE"] }));
      return new Promise(() => undefined);
    });
    expect(screen.getByRole("status").textContent).toContain("Đang tải dữ liệu");
    expect(screen.queryByText("Thành viên")).toBeNull();
  });

  it("thẻ số liệu chưa về: skeleton có nhãn 'đang tải', không có ký tự '…'", async () => {
    setup((url) => {
      if (url === "/auth/me/permissions") return Promise.resolve(envelope({ permissions: ["ORG_MEMBERS_MANAGE"] }));
      if (url === "/organizations/org-1") return Promise.resolve(envelope({ id: "org-1", name: "Trung tâm ABC", description: "" }));
      return new Promise(() => undefined);
    });
    expect(await screen.findByLabelText("Thành viên: đang tải")).toBeTruthy();
    expect(screen.queryByText("…")).toBeNull();
  });
});
