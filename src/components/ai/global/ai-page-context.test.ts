import { describe, expect, it } from "vitest";
import { derivePageContext, pageContextTitle, pageHasChip } from "./ai-page-context";

describe("derivePageContext", () => {
  it.each([
    ["/home", "STUDENT", { kind: "home", path: "/home" }],
    ["/", "TEACHER", { kind: "home", path: "/" }],
    ["/home", "PARENT", { kind: "parent", path: "/home" }],
    ["/courses/python-co-ban", "STUDENT", { kind: "course", id: "python-co-ban", path: "/courses/python-co-ban" }],
    ["/courses/python-co-ban/exercises", "STUDENT", { kind: "course", id: "python-co-ban", path: "/courses/python-co-ban/exercises" }],
    ["/learn/python-co-ban", "STUDENT", { kind: "course", id: "python-co-ban", path: "/learn/python-co-ban" }],
    ["/learn/python-co-ban/l-123", "STUDENT", { kind: "lesson", id: "l-123", path: "/learn/python-co-ban/l-123" }],
    ["/rooms/sess-9", "STUDENT", { kind: "live_session", id: "sess-9", path: "/rooms/sess-9" }],
    ["/rooms/sess-9/recordings", "TEACHER", { kind: "live_session", id: "sess-9", path: "/rooms/sess-9/recordings" }],
    ["/schedule", "STUDENT", { kind: "schedule", path: "/schedule" }],
    ["/teacher/schedule", "TEACHER", { kind: "schedule", path: "/teacher/schedule" }],
    ["/parent/children/c-1", "PARENT", { kind: "parent_child", id: "c-1", path: "/parent/children/c-1" }],
    ["/teacher/classes/cl-7", "TEACHER", { kind: "teacher_class", id: "cl-7", path: "/teacher/classes/cl-7" }],
    ["/teacher/classes/cl-7/attendance", "TEACHER", { kind: "teacher_class", id: "cl-7", path: "/teacher/classes/cl-7/attendance" }],
    ["/teacher/classes", "TEACHER", { kind: "teacher", path: "/teacher/classes" }],
    ["/teacher/courses/co-1", "TEACHER", { kind: "course", id: "co-1", path: "/teacher/courses/co-1" }],
    ["/teacher/courses/co-1/lessons/le-2", "TEACHER", { kind: "lesson", id: "le-2", path: "/teacher/courses/co-1/lessons/le-2" }],
    ["/teacher/courses/create", "TEACHER", { kind: "teacher", path: "/teacher/courses/create" }],
    ["/teacher/ai", "TEACHER", { kind: "studio", path: "/teacher/ai" }],
    ["/teacher", "TEACHER", { kind: "teacher", path: "/teacher" }],
    ["/admin/users", "SYSTEM_ADMIN", { kind: "other", path: "/admin/users" }],
    ["/courses", "STUDENT", { kind: "other", path: "/courses" }],
    ["/my-grades", "STUDENT", { kind: "other", path: "/my-grades" }],
  ])("%s (%s)", (pathname, role, expected) => {
    expect(derivePageContext(pathname, role)).toEqual(expected);
  });

  it("bỏ query/hash khỏi path để không gửi tham số riêng tư, và chịu được pathname rỗng", () => {
    expect(derivePageContext("/learn/a/b?exercise=1&token=secret#x", "STUDENT")).toEqual({
      kind: "lesson",
      id: "b",
      path: "/learn/a/b",
    });
    expect(derivePageContext(null, null)).toEqual({ kind: "home", path: "/" });
  });

  it("giải mã id trong URL; URL mã hoá hỏng thì coi là trang không xác định", () => {
    expect(derivePageContext("/courses/l%E1%BB%9Bp-1", "STUDENT").id).toBe("lớp-1");
    expect(derivePageContext("/courses/%E0%A4%A", "STUDENT")).toEqual({ kind: "other", path: "/courses/%E0%A4%A" });
  });

  it("cắt path quá dài", () => {
    expect(derivePageContext(`/x/${"a".repeat(500)}`, "STUDENT").path).toHaveLength(200);
  });
});

describe("chip Đang xem", () => {
  it("trang chủ và trang không xác định không có chip", () => {
    expect(pageHasChip({ kind: "home", path: "/home" })).toBe(false);
    expect(pageHasChip({ kind: "other", path: "/x" })).toBe(false);
    expect(pageHasChip({ kind: "course", id: "a", path: "/courses/a" })).toBe(true);
  });

  it("dùng tiêu đề trang (bỏ hậu tố thương hiệu), không có thì dùng nhãn theo loại trang", () => {
    const page = { kind: "course", id: "a", path: "/courses/a" } as const;
    expect(pageContextTitle(page, "Python cơ bản | ForteX")).toBe("Python cơ bản");
    expect(pageContextTitle(page, "ForteX — Learn Leap Lead")).toBe("Khoá học");
    expect(pageContextTitle(page, "")).toBe("Khoá học");
    expect(pageContextTitle({ kind: "parent_child", id: "c", path: "/parent/children/c" }, null)).toBe(
      "Hồ sơ học tập của con"
    );
  });
});
