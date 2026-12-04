/** Bảng lệnh Ctrl+K của khu /org lấy đúng menu tổ chức (SSOT `orgMenu`), tìm không dấu. */
import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// GD0: khu /org vào theo quyền tổ chức (GET /auth/me/permissions); chủ tổ chức giữ đủ quyền.
vi.mock("@/services/auth.service", async (orig) => {
  const actual = await orig<typeof import("@/services/auth.service")>();
  const { ORG_PERMISSIONS } = await import("@/lib/org-permissions");
  return { ...actual, authService: { ...actual.authService, getMyPermissions: vi.fn(async () => [...ORG_PERMISSIONS]) } };
});

import OrgLayout from "./layout";
import { orgMenu } from "@/lib/org-menu";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";

beforeEach(() => {
  useAuthStore.getState().reset();
  useAuthStore.getState().setSessionStatus("authenticated");
  useAuthStore.getState().setActiveRole("ORG_OWNER");
  useAuthStore.getState().setActiveOrg({ id: "org-1", name: "Trường ABC" });
  useAuthStore.getState().setActiveUnifiedRole({ id: "r-owner", type: "organization", role_name: "ORG_OWNER", organization_id: "org-1", organization_name: "Trường ABC" } as never);
});

describe("(org)/layout — bảng lệnh Ctrl+K", () => {
  it("mở bằng nút trên header, liệt kê đủ mục menu tổ chức và lọc không dấu", async () => {
    renderWithProviders(
      <OrgLayout>
        <div>NOI DUNG TO CHUC</div>
      </OrgLayout>
    );
    await screen.findByText("NOI DUNG TO CHUC");

    fireEvent.click(screen.getByRole("button", { name: /Tìm chức năng/ }));
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(orgMenu.map((item) => `${item.label}${item.description}`));

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "thanh vien" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Thành viênThêm, gỡ và đổi vai thành viên",
    ]);
  });
});
