import { describe, expect, it } from "vitest";
import {
  classStatusTab,
  countClassesByTab,
  filterClasses,
  groupClassesByCourse,
  packClassGroups,
  parseStatusTab,
  type ClassListFilters,
} from "./teacher-class-grouping";

const C = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: id, course_id: "", status: "active", ...extra });
const ALL: ClassListFilters = { query: "", tab: "teaching", courseId: "all", source: "all" };

describe("classStatusTab", () => {
  it("lưu trữ / đã kết thúc (chỉ theo is_ended) / đang dạy / nháp (cả khi thiếu status)", () => {
    expect(classStatusTab({ status: "archived", is_ended: true })).toBe("archived");
    expect(classStatusTab({ status: "active", is_ended: true })).toBe("ended");
    expect(classStatusTab({ status: "active" })).toBe("teaching");
    expect(classStatusTab({ status: "draft" })).toBe("draft");
    expect(classStatusTab({})).toBe("draft");
  });

  it("parseStatusTab: giá trị lạ hoặc vắng về 'teaching'; đếm theo tab", () => {
    expect(parseStatusTab("ended")).toBe("ended");
    expect(parseStatusTab("xyz")).toBe("teaching");
    expect(parseStatusTab(null)).toBe("teaching");
    expect(countClassesByTab([C("a"), C("b", { is_ended: true }), C("c", { status: "draft" })])).toEqual({
      teaching: 1, draft: 1, ended: 1, archived: 0,
    });
  });
});

describe("filterClasses", () => {
  const list = [
    C("Lớp ReactJS K12", { course_id: "r" }),
    C("Đồ hoạ cơ bản", { course_id: "d", organization_id: "org-1" }),
    C("Flutter K5", { is_ended: true, course_id: "r" }),
  ];
  it("tìm không dấu, không phân biệt hoa thường (cả chữ đ)", () => {
    expect(filterClasses(list, { ...ALL, query: "lop react" }).map((c) => c.id)).toEqual(["Lớp ReactJS K12"]);
    expect(filterClasses(list, { ...ALL, query: "do hoa" }).map((c) => c.id)).toEqual(["Đồ hoạ cơ bản"]);
  });
  it("lọc theo tab, khoá và nguồn (cá nhân / tổ chức)", () => {
    expect(filterClasses(list, { ...ALL, tab: "ended" }).map((c) => c.id)).toEqual(["Flutter K5"]);
    expect(filterClasses(list, { ...ALL, courseId: "d" }).map((c) => c.id)).toEqual(["Đồ hoạ cơ bản"]);
    expect(filterClasses(list, { ...ALL, source: "personal" }).map((c) => c.id)).toEqual(["Lớp ReactJS K12"]);
    expect(filterClasses(list, { ...ALL, source: "org-1" }).map((c) => c.id)).toEqual(["Đồ hoạ cơ bản"]);
  });
});

describe("groupClassesByCourse", () => {
  it("nhóm khoá trước (theo buổi tới gần nhất), rồi nhóm tổ chức, cuối cùng 'Lớp khác'; trong nhóm: buổi tới rồi tên", () => {
    const next: Record<string, number> = { b2: 100, a1: 300 };
    const groups = groupClassesByCourse(
      [
        C("x-personal"),
        C("o1", { organization_id: "org-1", course_id: "foreign" }),
        C("a2", { course_id: "A" }),
        C("a1", { course_id: "A" }),
        C("b2", { course_id: "B" }),
        C("b1", { course_id: "B" }),
      ],
      {
        courseTitles: new Map([["A", "Khoá A"], ["B", "Khoá B"]]),
        organizationName: (id) => (id === "org-1" ? "Trung tâm ABC" : "Tổ chức"),
        nextStart: (id) => next[id],
      },
    );
    expect(groups.map((g) => g.title)).toEqual(["Khoá B", "Khoá A", "Lớp của Trung tâm ABC", "Lớp khác"]);
    expect(groups[0].classes.map((c) => c.id)).toEqual(["b2", "b1"]);
    expect(groups[1].classes.map((c) => c.id)).toEqual(["a1", "a2"]);
    expect(groups[0].courseId).toBe("B");
    expect(groups[2].courseId).toBeUndefined();
  });
});

describe("packClassGroups", () => {
  it("nhóm 1 lớp liền nhau dồn chung một hàng; nhóm nhiều lớp đứng riêng; giữ thứ tự", () => {
    const g = (key: string, n: number) => ({ key, title: key, classes: Array.from({ length: n }, (_, i) => `${key}${i}`) });
    const rows = packClassGroups([g("a", 1), g("b", 1), g("c", 3), g("d", 1)]);
    expect(rows.map((r) => (r.kind === "full" ? r.group.key : r.groups.map((x) => x.key).join("+")))).toEqual(["a+b", "c", "d"]);
    expect(rows.map((r) => r.kind)).toEqual(["packed", "full", "packed"]);
  });
});
