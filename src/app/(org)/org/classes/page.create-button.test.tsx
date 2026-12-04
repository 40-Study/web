/** ORG-1.5: nút "Tạo lớp" chỉ hiện với người có ORG_CLASSES_MANAGE ở tổ chức đang chọn. */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ granted: [] as string[] }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/org/classes",
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("@/hooks/queries/use-org-area", () => ({
  useActiveOrgId: () => "org-1",
  useOrgClasses: () => ({ data: { classes: [], total: 0 }, isLoading: false, isError: false, error: null, refetch: vi.fn(), isFetching: false }),
}));
vi.mock("@/hooks/queries/use-org-held-permissions", () => ({
  useOrgHeldPermissions: () => ({ status: "ready", has: (...p: string[]) => p.some((x) => state.granted.includes(x)), refetch: vi.fn() }),
}));
vi.mock("@/components/org/org-class-create-dialog", () => ({
  OrgClassCreateDialog: ({ open, orgId }: { open: boolean; orgId: string }) => (open ? <div role="dialog">tạo lớp trong {orgId}</div> : null),
}));

import OrgClassesPage from "./page";

beforeEach(() => {
  state.granted = [];
});

describe("/org/classes — nút Tạo lớp", () => {
  it("có ORG_CLASSES_MANAGE: hiện nút và mở hộp tạo lớp của tổ chức đang chọn", async () => {
    state.granted = ["ORG_CLASSES_MANAGE"];
    render(<OrgClassesPage />);
    screen.getByRole("button", { name: /Tạo lớp/ }).click();
    expect(await screen.findByRole("dialog")).toHaveProperty("textContent", "tạo lớp trong org-1");
  });

  it("chỉ có ORG_CLASSES_VIEW hoặc chưa có quyền nào: không có nút", () => {
    state.granted = ["ORG_CLASSES_VIEW"];
    render(<OrgClassesPage />);
    expect(screen.queryByRole("button", { name: /Tạo lớp/ })).toBeNull();
  });
});
