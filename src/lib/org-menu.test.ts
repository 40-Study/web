/** GD0 W0a: menu khu /org lọc theo quyền tổ chức, mục GD1/GD2 khai báo trước nhưng ẩn, chủ tổ chức thấy mọi mục đã mở. GD1 W1d: mở Lịch tổng, Chi nhánh & phòng. */
import { describe, expect, it } from "vitest";
import { ORG_MENU_ITEMS, groupOrgMenu, orgMenu, visibleOrgMenu } from "./org-menu";
import { ORG_PERMISSIONS, type OrgPermission } from "./org-permissions";

const access = (perms: readonly OrgPermission[], isOwner = false) => ({
  isOwner,
  hasAny: (req: readonly OrgPermission[]) => req.some((p) => perms.includes(p)),
});
const ALL_OPEN = [
  "Tổng quan", "Thành viên", "Lớp học", "Phí sàn", "Ví tổ chức", "Lịch tổng", "Chi nhánh & phòng", "Đơn nghỉ GV", "Bảng công", "Nhật ký hoạt động", "Vai trò",
  "Cài đặt tổ chức",
];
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
      "Khoá học", "Danh mục", "Học viên",
    ]);
    expect(labels(ORG_PERMISSIONS)).toEqual(ALL_OPEN);
    expect(orgMenu.map((i) => i.label)).toEqual(ALL_OPEN);
  });

  it("mục Nhân sự / Hợp đồng đã bỏ hẳn (chủ trung tâm bỏ phạm vi HR)", () => {
    const hrefs = ORG_MENU_ITEMS.map((i) => i.href);
    expect(hrefs).not.toContain("/org/staff");
    expect(hrefs).not.toContain("/org/contracts");
  });

  it("chủ tổ chức thấy mọi mục đã mở dù chưa có quyền mới (trước backfill)", () => {
    expect(labels(["ORG_MEMBERS_MANAGE"], true)).toEqual(ALL_OPEN);
    expect(labels([], true)).toEqual(ALL_OPEN);
  });

  it("lọc theo quyền any-of: VIEW hoặc MANAGE đều đủ", () => {
    // Chi nhánh & phòng: người xem lớp / xếp lịch cũng đọc được (chọn phòng), trang tự chuyển sang chỉ đọc.
    expect(labels(["ORG_CLASSES_VIEW"])).toEqual(["Lớp học", "Lịch tổng", "Chi nhánh & phòng"]);
    expect(labels(["ORG_CLASSES_MANAGE"])).toEqual(["Lớp học", "Lịch tổng", "Chi nhánh & phòng"]);
    expect(labels(["ORG_SCHEDULE_MANAGE"])).toEqual(["Lịch tổng", "Chi nhánh & phòng"]);
    expect(labels(["ORG_BRANCHES_MANAGE"])).toEqual(["Chi nhánh & phòng"]);
    expect(labels(["ORG_FINANCE_VIEW"])).toEqual(["Phí sàn", "Ví tổ chức"]);
    expect(labels(["ORG_DASHBOARD_VIEW", "ORG_PLATFORM_FEE_MANAGE"])).toEqual(["Tổng quan", "Phí sàn"]);
    expect(labels(["ORG_ROLES_MANAGE"])).toEqual(["Vai trò"]);
    expect(labels(["ORG_AUDIT_VIEW"])).toEqual(["Nhật ký hoạt động"]);
    expect(labels(["ORG_LEAVE_APPROVE"])).toEqual(["Đơn nghỉ GV"]);
    expect(labels(["ORG_TIMESHEETS_VIEW"])).toEqual(["Bảng công"]);
    expect(labels(["ORG_TIMESHEETS_APPROVE"])).toEqual(["Bảng công"]);
    expect(labels([])).toEqual([]);
  });

  it("gom nhóm theo thứ tự nhóm, bỏ nhóm rỗng", () => {
    const groups = groupOrgMenu(visibleOrgMenu(access(ORG_PERMISSIONS)));
    expect(groups.map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      [null, ["Tổng quan"]],
      ["Đào tạo", ["Lớp học", "Lịch tổng", "Chi nhánh & phòng"]],
      ["Nhân sự", ["Thành viên", "Đơn nghỉ GV", "Bảng công"]],
      ["Tài chính", ["Phí sàn", "Ví tổ chức"]],
      ["Quản trị", ["Nhật ký hoạt động", "Vai trò", "Cài đặt tổ chức"]],
    ]);
    expect(groupOrgMenu(visibleOrgMenu(access(["ORG_FINANCE_VIEW"])))).toEqual([
      expect.objectContaining({ id: "finance" }),
    ]);
  });
});
