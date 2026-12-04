import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PermissionMatrix } from "./permission-matrix";

const PERMS = [
  { id: "1", name: "ORG_MEMBERS_MANAGE", description: "Quản lý thành viên" },
  { id: "2", name: "ORG_FINANCE_VIEW", description: "Xem tài chính" },
  { id: "3", name: "LEGACY_PERM" },
];

describe("PermissionMatrix", () => {
  it("không có nhóm: danh sách phẳng, nhãn là mã quyền (như /admin/roles)", () => {
    const onToggle = vi.fn();
    render(
      <PermissionMatrix permissions={PERMS} selected={["ORG_FINANCE_VIEW"]} onToggle={onToggle} />
    );
    expect(screen.queryByRole("group")).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: "ORG_FINANCE_VIEW" }).getAttribute("aria-checked")
    ).toBe("true");
    fireEvent.click(screen.getByRole("checkbox", { name: "ORG_MEMBERS_MANAGE" }));
    expect(onToggle).toHaveBeenCalledWith("ORG_MEMBERS_MANAGE");
  });

  it("có nhóm: chia theo nhóm, quyền ngoài nhóm vào 'Khác', bỏ nhóm rỗng, khoá khi chỉ xem", () => {
    render(
      <PermissionMatrix
        permissions={PERMS}
        selected={[]}
        onToggle={() => undefined}
        disabled
        groups={[
          { label: "Chung", names: ["ORG_MEMBERS_MANAGE"] },
          { label: "Tài chính", names: ["ORG_FINANCE_VIEW"] },
          { label: "Nhân sự", names: ["ORG_STAFF_VIEW"] },
        ]}
      />
    );
    expect(screen.getAllByRole("group").map((g) => g.querySelector("legend")?.textContent)).toEqual(
      ["Chung", "Tài chính", "Khác"]
    );
    const finance = within(screen.getByRole("group", { name: "Tài chính" })).getByRole("checkbox", {
      name: /Xem tài chính/,
    });
    expect((finance as HTMLButtonElement).disabled).toBe(true);
    expect(
      within(screen.getByRole("group", { name: "Khác" })).getByRole("checkbox", {
        name: "LEGACY_PERM",
      })
    ).toBeTruthy();
  });
});
