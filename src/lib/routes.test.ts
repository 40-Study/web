/**
 * Review PR #26 MAJOR #1 — `ROLE_SCOPED_ROUTES`/`isRouteAllowedForRole` là
 * NGUỒN DUY NHẤT quyết định cả menu (sidebar.tsx/bottom-nav.tsx) lẫn route
 * guard (`(app)/layout.tsx`). Test này duyệt "mỗi role x mỗi route cấu hình"
 * y như coordinator yêu cầu — cả chiều cho phép LẪN chiều từ chối, để không
 * ai âm thầm thêm route vào bảng mà quên chiều còn lại.
 */

import { describe, expect, it } from "vitest";
import {
  ROLE_SCOPED_PATTERNS,
  ROLE_SCOPED_ROUTES,
  canAccessStudentOnlyRoute,
  getRoleHomeRoute,
  getRoleRestrictedNotice,
  getRoleRestrictedRedirect,
  isAdminAreaRole,
  isRouteAllowedForRole,
  resolveNavRole,
  resolveRoleAwareHref,
  type NavRole,
} from "./routes";

const ALL_ROLES: NavRole[] = ["GUEST", "STUDENT", "PARENT", "ADMIN"];

describe("isRouteAllowedForRole — ma trận role x route (ROLE_SCOPED_ROUTES)", () => {
  for (const entry of ROLE_SCOPED_ROUTES) {
    for (const role of ALL_ROLES) {
      const expected = entry.roles.includes(role);
      it(`${entry.href} x ${role} -> ${expected ? "CHO PHÉP" : "TỪ CHỐI"}`, () => {
        expect(isRouteAllowedForRole(entry.href, role)).toBe(expected);
      });
    }
  }

  for (const entry of ROLE_SCOPED_PATTERNS) {
    for (const role of ALL_ROLES) {
      const expected = entry.roles.includes(role);
      it(`pattern ${entry.example} x ${role} -> ${expected ? "CHO PHÉP" : "TỪ CHỐI"}`, () => {
        expect(isRouteAllowedForRole(entry.example, role)).toBe(expected);
      });
    }
  }

  it("cuộc thi: phụ huynh xem danh sách + chi tiết, bị chặn làm bài/kết quả/chứng nhận", () => {
    expect(isRouteAllowedForRole("/contests", "PARENT")).toBe(true);
    expect(isRouteAllowedForRole("/contests/thi-git", "PARENT")).toBe(true);
    for (const sub of ["play", "result", "certificate"]) {
      expect(isRouteAllowedForRole(`/contests/thi-git/${sub}`, "PARENT")).toBe(false);
      expect(isRouteAllowedForRole(`/contests/thi-git/${sub}`, "STUDENT")).toBe(true);
    }
    // Slug trùng tên route con KHÔNG bị coi là route con (chỉ segment thứ 3 mới tính)
    expect(isRouteAllowedForRole("/contests/play", "PARENT")).toBe(true);
  });

  it("cuộc thi: phụ huynh bị chặn route con -> về trang chi tiết cuộc thi, không về /home", () => {
    expect(getRoleRestrictedRedirect("/contests/thi-git/play", "PARENT")).toBe("/contests/thi-git");
    expect(getRoleRestrictedRedirect("/contests/thi-git/certificate/", "PARENT")).toBe("/contests/thi-git");
    expect(getRoleRestrictedRedirect("/achievements", "PARENT")).toBe("/home");
  });

  it("route con (vd /achievements/detail) thừa hưởng quyền của route cha", () => {
    expect(isRouteAllowedForRole("/achievements/detail", "PARENT")).toBe(false);
    expect(isRouteAllowedForRole("/achievements/detail", "STUDENT")).toBe(true);
  });

  it("route không nằm trong bảng -> luôn cho qua ở tầng này (không bị hạn chế bởi cơ chế này)", () => {
    expect(isRouteAllowedForRole("/notifications", "PARENT")).toBe(true);
    expect(isRouteAllowedForRole("/checkout", "GUEST")).toBe(true);
  });

  it("/leaderboard bị ẩn với PARENT (coordinator: 'Ẩn luôn Bảng xếp hạng với phụ huynh') dù chưa từng có trong menu", () => {
    expect(isRouteAllowedForRole("/leaderboard", "PARENT")).toBe(false);
    expect(isRouteAllowedForRole("/leaderboard", "STUDENT")).toBe(true);
  });

  // Bỏ entry "/friends" khỏi ROLE_SCOPED_ROUTES làm test này ĐỎ (phụ huynh lại vào được).
  it("/friends: phụ huynh bị chặn và được đưa về /home, học viên vẫn vào", () => {
    expect(isRouteAllowedForRole("/friends", "PARENT")).toBe(false);
    expect(isRouteAllowedForRole("/friends", "STUDENT")).toBe(true);
    expect(getRoleRestrictedRedirect("/friends", "PARENT")).toBe("/home");
  });

  // QA2 F-10: bỏ entry "/wishlist" làm test này ĐỎ (phụ huynh gõ URL vẫn vào trang yêu thích của học viên).
  it("/wishlist: phụ huynh bị chặn và được đưa về /home, học viên vẫn vào", () => {
    expect(isRouteAllowedForRole("/wishlist", "PARENT")).toBe(false);
    expect(isRouteAllowedForRole("/wishlist", "STUDENT")).toBe(true);
    expect(getRoleRestrictedRedirect("/wishlist", "PARENT")).toBe("/home");
  });

  // Bỏ hai entry khỏi ROLE_SCOPED_ROUTES làm test này ĐỎ: menu của học viên mất mục và phụ huynh gõ URL vẫn vào được.
  it("/livestream và /my-grades: chỉ học viên, phụ huynh bị đưa về /home", () => {
    for (const href of ["/livestream", "/my-grades"]) {
      expect(isRouteAllowedForRole(href, "STUDENT")).toBe(true);
      expect(isRouteAllowedForRole(href, "PARENT")).toBe(false);
      expect(isRouteAllowedForRole(href, "GUEST")).toBe(false);
      expect(isRouteAllowedForRole(href, "ADMIN")).toBe(false);
      expect(getRoleRestrictedRedirect(href, "PARENT")).toBe("/home");
    }
  });

  // resolveNavRole quy TEACHER về STUDENT nên bảng NavRole không chặn được giáo viên; hàm theo vai THẬT chặn.
  it("canAccessStudentOnlyRoute: /livestream, /my-grades chỉ vai STUDENT thật; route khác không bị ảnh hưởng", () => {
    for (const href of ["/livestream", "/livestream/x", "/my-grades"]) {
      expect(canAccessStudentOnlyRoute(href, "STUDENT")).toBe(true);
      expect(canAccessStudentOnlyRoute(href, "TEACHER")).toBe(false);
      expect(canAccessStudentOnlyRoute(href, "PARENT")).toBe(false);
    }
    expect(canAccessStudentOnlyRoute("/my-grades-old", "TEACHER")).toBe(true);
    expect(canAccessStudentOnlyRoute("/messages", "TEACHER")).toBe(true);
  });

  // Q5-T15: giảng viên gõ thẳng /my-courses, /schedule từng thấy trang học viên trong khung giảng viên.
  it("Q5-T15: /my-courses và /schedule chỉ vai STUDENT thật; giảng viên được đưa về trang giảng viên tương ứng", () => {
    for (const [href, target] of [["/my-courses", "/teacher/courses"], ["/schedule", "/teacher/schedule"]] as const) {
      expect(canAccessStudentOnlyRoute(href, "STUDENT")).toBe(true);
      expect(canAccessStudentOnlyRoute(href, "TEACHER")).toBe(false);
      expect(canAccessStudentOnlyRoute(`${href}/x`, "TEACHER")).toBe(false);
      expect(getRoleRestrictedRedirect(href, "TEACHER")).toBe(target);
      // Vai khác không đổi đích: phụ huynh vẫn về /home.
      expect(getRoleRestrictedRedirect(href, "PARENT")).toBe("/home");
    }
    // Trang giảng viên tên gần giống không bị chặn.
    expect(canAccessStudentOnlyRoute("/teacher/schedule", "TEACHER")).toBe(true);
    expect(canAccessStudentOnlyRoute("/schedule-old", "TEACHER")).toBe(true);
  });

  // L2: lời nhắn và link nội bộ của giảng viên không được dẫn tới trang chủ/guard sai.
  it("Q5-T15 (L2): toast của giảng viên ở /my-courses, /schedule không nói 'trang chủ'; vai khác giữ lời nhắn cũ", () => {
    for (const href of ["/my-courses", "/schedule/x"]) {
      expect(getRoleRestrictedNotice(href, "TEACHER", "Giảng viên").description).not.toContain("trang chủ");
      expect(getRoleRestrictedNotice(href, "TEACHER", "Giảng viên").description).toContain("giảng viên");
      expect(getRoleRestrictedNotice(href, "PARENT", "Phụ huynh").description).toContain("trang chủ");
    }
    // /livestream giữ lời nhắn riêng của Q3-24.
    expect(getRoleRestrictedNotice("/livestream", "TEACHER", "Giảng viên").title).toContain("Lịch giảng dạy");
  });

  it("Q5-T15 (L2): resolveRoleAwareHref trỏ giảng viên tới trang giảng viên, vai khác giữ nguyên link", () => {
    expect(resolveRoleAwareHref("/my-courses", "TEACHER")).toBe("/teacher/courses");
    expect(resolveRoleAwareHref("/schedule", "TEACHER")).toBe("/teacher/schedule");
    expect(resolveRoleAwareHref("/my-courses", "STUDENT")).toBe("/my-courses");
    expect(resolveRoleAwareHref("/my-courses", null)).toBe("/my-courses");
    expect(resolveRoleAwareHref("/notifications", "TEACHER")).toBe("/notifications");
    // Đích của link luôn được guard cho phép: không vòng lặp chuyển hướng.
    expect(canAccessStudentOnlyRoute(resolveRoleAwareHref("/my-courses", "TEACHER"), "TEACHER")).toBe(true);
  });

  it("/settings/family và /messages cho cả STUDENT lẫn PARENT (không phải route học sinh-only)", () => {
    expect(isRouteAllowedForRole("/settings/family", "STUDENT")).toBe(true);
    expect(isRouteAllowedForRole("/settings/family", "PARENT")).toBe(true);
    expect(isRouteAllowedForRole("/messages", "STUDENT")).toBe(true);
    expect(isRouteAllowedForRole("/messages", "PARENT")).toBe(true);
  });

  // Q6-T02: bỏ realStudentOnly khỏi một entry làm test này ĐỎ: giảng viên gõ thẳng URL lại thấy trang học viên.
  it("Q6-T02: mọi route học viên-only còn lại chặn giảng viên; học viên vào được; đích có trang giảng viên tương ứng", () => {
    const hrefs = ["/my-assignments", "/my-attendance", "/certificates", "/wishlist", "/groups", "/coins", "/achievements", "/leaderboard"];
    for (const href of hrefs) {
      expect(canAccessStudentOnlyRoute(href, "STUDENT")).toBe(true);
      expect(canAccessStudentOnlyRoute(`${href}/x`, "TEACHER")).toBe(false);
      expect(canAccessStudentOnlyRoute(href, "TEACHER")).toBe(false);
      expect(canAccessStudentOnlyRoute(href, "PARENT")).toBe(false);
    }
    expect(getRoleRestrictedRedirect("/my-assignments", "TEACHER")).toBe("/teacher/assignments");
    expect(getRoleRestrictedRedirect("/my-attendance", "TEACHER")).toBe("/teacher/classes");
    // Không có trang giảng viên tương ứng: về trang chủ giảng viên, và lời nhắn nói đúng như vậy.
    expect(getRoleRestrictedRedirect("/coins", "TEACHER")).toBe("/teacher/schedule");
    expect(getRoleRestrictedNotice("/coins", "TEACHER", "Giảng viên").description).toContain("trang chủ");
    expect(getRoleRestrictedRedirect("/my-assignments", "PARENT")).toBe("/home");
  });

  // Q6-T03: /settings/family mở cho học viên VÀ phụ huynh, chỉ giảng viên bị chặn (realStudentOnly sẽ đá cả phụ huynh).
  it("Q6-T03: /settings/family chặn giảng viên, giữ nguyên cho học viên và phụ huynh", () => {
    expect(canAccessStudentOnlyRoute("/settings/family", "TEACHER")).toBe(false);
    expect(canAccessStudentOnlyRoute("/settings/family", "STUDENT")).toBe(true);
    expect(canAccessStudentOnlyRoute("/settings/family", "PARENT")).toBe(true);
    expect(isRouteAllowedForRole("/settings/family", "PARENT")).toBe(true);
    expect(canAccessStudentOnlyRoute("/settings", "TEACHER")).toBe(true);
    expect(getRoleRestrictedRedirect("/settings/family", "TEACHER")).toBe("/teacher/schedule");
  });
});

describe("GD0: vai quản lý tổ chức (quản trị, giáo vụ, kế toán)", () => {
  it.each(["ORG_OWNER", "ORG_ADMIN", "ORG_ACADEMIC", "ORG_ACCOUNTANT"])("%s về /org và là vai quản trị, không phải học viên", (role) => {
    expect(getRoleHomeRoute(role)).toBe("/org");
    expect(resolveNavRole(true, role)).toBe("ADMIN");
    expect(isAdminAreaRole(role)).toBe(true);
  });

  it("vai học/dạy giữ nguyên", () => {
    expect(resolveNavRole(true, "STUDENT")).toBe("STUDENT");
    expect(resolveNavRole(true, "TEACHER")).toBe("STUDENT");
    expect(resolveNavRole(true, "ORG_TEACHER")).toBe("STUDENT");
    expect(resolveNavRole(true, "PARENT")).toBe("PARENT");
    expect(resolveNavRole(true, "SYSTEM_ADMIN")).toBe("ADMIN");
    expect(isAdminAreaRole("ORG_TEACHER")).toBe(false);
    expect(isAdminAreaRole(null)).toBe(false);
  });
});

