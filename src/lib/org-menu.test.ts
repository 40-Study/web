/** GD0 W0a: menu khu /org lọc theo quyền tổ chức, mục GD1/GD2 khai báo trước nhưng ẩn, chủ tổ chức thấy mọi mục đã mở. */
import { describe, expect, it } from "vitest";
import { ORG_MENU_ITEMS, groupOrgMenu, orgMenu, visibleOrgMenu } from "./org-menu";
import { ORG_PERMISSIONS, type OrgPermission } from "./org-permissions";

const access = (perms: readonly OrgPermission[], isOwner = false) => ({
  isOwner,
  hasAny: (req: readonly OrgPermission[]) => req.some((p) => perms.includes(p)),
});
const labels = (perms: readonly OrgPermission[], isOwner = false) => visibleOrgMenu(access(perms, isOwner)).map((i) => i.label);

describe("org-menu", () => {
  it("mỗi mục khai báo quyền yêu cầu là quyền tổ chức thật", () => {
    for (const item of ORG_MENU_ITEMS) {
      expect(item.requires.length, item.href).toBeGreaterThan(0);
      for (const p of item.requires) expect(ORG_PERMISSIONS, `${item.href}: ${p}`).toContain(p);
    }
  });

  it("mục GD1/GD2 khai báo sẵn nhưng ẩn, kể cả với người đủ quyền", () => {
    const hidden = ORG_MENU_ITEMS.filter((i) => i.hidden).map((i) => i.label);
    expect(hidden).toEqual([
      "Khoá học", "Danh mục", "Lịch tổng", "Chi nhánh & phòng", "Học viên",
      "Nhân sự", "Hợp đồng", "Bảng công",
    ]);
    expect(labels(ORG_PERMISSIONS)).toEqual(["Tổng quan", "Thành viên", "Lớp học", "Phí sàn", "Đơn nghỉ GV", "Nhật ký hoạt động", "Vai trò", "Cài đặt tổ chức"]);
    expect(orgMenu.map((i) => i.label)).toEqual(["Tổng quan", "Thành viên", "Lớp học", "Phí sàn", "Đơn nghỉ GV", "Nhật ký hoạt động", "Vai trò", "Cài đặt tổ chức"]);
  });

  it("chủ tổ chức thấy mọi mục đã mở dù chưa có quyền mới (trước backfill)", () => {
    expect(labels(["ORG_MEMBERS_MANAGE"], true)).toEqual(["Tổng quan", "Thành viên", "Lớp học", "Phí sàn", "Đơn nghỉ GV", "Nhật ký hoạt động", "Vai trò", "Cài đặt tổ chức"]);
    expect(labels([], true)).toEqual(["Tổng quan", "Thành viên", "Lớp học", "Phí sàn", "Đơn nghỉ GV", "Nhật ký hoạt động", "Vai trò", "Cài đặt tổ chức"]);
  });

  it("lọc theo quyền any-of: VIEW hoặc MANAGE đều đủ", () => {
    expect(labels(["ORG_CLASSES_VIEW"])).toEqual(["Lớp học"]);
    expect(labels(["ORG_CLASSES_MANAGE"])).toEqual(["Lớp học"]);
    expect(labels(["ORG_FINANCE_VIEW"])).toEqual(["Phí sàn"]);
    expect(labels(["ORG_DASHBOARD_VIEW", "ORG_PLATFORM_FEE_MANAGE"])).toEqual(["Tổng quan", "Phí sàn"]);
    expect(labels(["ORG_ROLES_MANAGE"])).toEqual(["Vai trò"]);
    expect(labels(["ORG_AUDIT_VIEW"])).toEqual(["Nhật ký hoạt động"]);
    expect(labels(["ORG_LEAVE_APPROVE"])).toEqual(["Đơn nghỉ GV"]);
    expect(labels([])).toEqual([]);
  });

  it("gom nhóm theo thứ tự nhóm, bỏ nhóm rỗng", () => {
    const groups = groupOrgMenu(visibleOrgMenu(access(ORG_PERMISSIONS)));
    expect(groups.map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      [null, ["Tổng quan"]],
      ["Đào tạo", ["Lớp học"]],
      ["Nhân sự", ["Thành viên", "Đơn nghỉ GV"]],
      ["Tài chính", ["Phí sàn"]],
      ["Quản trị", ["Nhật ký hoạt động", "Vai trò", "Cài đặt tổ chức"]],
    ]);
    expect(groupOrgMenu(visibleOrgMenu(access(["ORG_FINANCE_VIEW"])))).toEqual([
      expect.objectContaining({ id: "finance" }),
    ]);
  });
});
