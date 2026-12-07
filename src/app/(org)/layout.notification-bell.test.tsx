/**
 * Thanh đầu khu /org dùng chung chuông thông báo với các khu khác; chuyển vai nằm trong menu avatar (RoleSwitchList).
 */

import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/auth.service", async (orig) => {
  const actual = await orig<typeof import("@/services/auth.service")>();
  const { ORG_PERMISSIONS } = await import("@/lib/org-permissions");
  return { ...actual, authService: { ...actual.authService, getMyPermissions: vi.fn(async () => [...ORG_PERMISSIONS]) } };
});

import OrgLayout from "./layout";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";

beforeEach(() => {
  useAuthStore.getState().reset();
});

describe("(org)/layout — chuông thông báo", () => {
  it("hiện chuông thông báo trên thanh đầu", async () => {
    useAuthStore.getState().setSessionStatus("authenticated");
    useAuthStore.getState().setActiveRole("ORG_OWNER");
    useAuthStore.getState().setActiveOrg({ id: "org-1", name: "Trường ABC" });
    useAuthStore.getState().setActiveUnifiedRole({ id: "r-owner", type: "organization", role_name: "ORG_OWNER", organization_id: "org-1", organization_name: "Trường ABC" } as never);

    renderWithProviders(
      <OrgLayout>
        <div>NOI DUNG TO CHUC</div>
      </OrgLayout>
    );

    await screen.findByText("NOI DUNG TO CHUC");
    expect(screen.getByRole("button", { name: /^Thông báo/ })).toBeTruthy();
  });
});
