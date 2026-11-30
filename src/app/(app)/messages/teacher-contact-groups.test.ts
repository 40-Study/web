import { describe, expect, it } from "vitest";
import type { TeacherContactContextDTO, TeacherContactDTO } from "@/services/teacher-contacts.service";
import {
  ALL_FILTER,
  buildRoleLabelMap,
  classOptionsForCourse,
  contactRoleLabel,
  contactSubtitle,
  countByKind,
  filterContacts,
  groupContacts,
  parentsOfStudent,
} from "./teacher-contact-groups";

const ctx = (over: Partial<TeacherContactContextDTO>): TeacherContactContextDTO => ({
  course_id: null,
  course_name: null,
  class_id: null,
  class_name: null,
  completed: false,
  ...over,
});

const student = (id: string, name: string, contexts: TeacherContactContextDTO[]): TeacherContactDTO => ({
  user_id: id,
  kind: "student",
  name,
  user_name: `${id}.user`,
  is_online: false,
  is_blocked: false,
  contexts,
  children: [],
});

const parent = (id: string, name: string, children: { user_id: string; name: string }[]): TeacherContactDTO => ({
  user_id: id,
  kind: "parent",
  name,
  user_name: `${id}.user`,
  is_online: false,
  is_blocked: false,
  contexts: [],
  children,
});

const py10 = ctx({ course_id: "c1", course_name: "Python cơ bản", class_id: "k1", class_name: "10A1" });
const toanClass = ctx({ class_id: "k2", class_name: "Toán tư duy" });
const done = ctx({ course_id: "c1", course_name: "Python cơ bản", completed: true });

const an = student("s1", "Nguyễn Văn An", [py10]);
const ha = student("s2", "Đỗ Thu Hà", [toanClass]);
const khanh = student("s3", "Vũ Khánh", [done]);
const multi = student("s4", "Lê Minh Bảo", [toanClass, py10]);
const binh = parent("p1", "Trần Thị Bình", [{ user_id: "s1", name: "Nguyễn Văn An" }]);
const tam = parent("p2", "Lê Văn Tâm", [
  { user_id: "s4", name: "Lê Minh Bảo" },
  { user_id: "s5", name: "Lê Minh Châu" },
]);
// Học viên (người lớn) đồng thời là phụ huynh của An: backend trả MỘT dòng kind=student có cả contexts và children.
const lan: TeacherContactDTO = {
  ...student("s6", "Phạm Lan", [ctx({ course_id: "c1", course_name: "Python cơ bản", class_id: "k1", class_name: "10A1" })]),
  children: [{ user_id: "s1", name: "Nguyễn Văn An" }],
};
const all = [an, ha, khanh, multi, binh, tam];

const base = { kind: "student" as const, query: "", courseId: ALL_FILTER, classId: ALL_FILTER };

describe("filterContacts", () => {
  it("giữ đúng tab", () => {
    expect(filterContacts(all, base).map((c) => c.user_id)).toEqual(["s1", "s2", "s3", "s4"]);
    expect(filterContacts(all, { ...base, kind: "parent" }).map((c) => c.user_id)).toEqual(["p1", "p2"]);
  });

  it("tìm không phân biệt dấu và hoa thường, cả theo user_name", () => {
    expect(filterContacts(all, { ...base, query: "do thu ha" }).map((c) => c.user_id)).toEqual(["s2"]);
    expect(filterContacts(all, { ...base, query: "S1.USER" }).map((c) => c.user_id)).toEqual(["s1"]);
  });

  it("tab phụ huynh tìm được theo tên con", () => {
    expect(filterContacts(all, { ...base, kind: "parent", query: "chau" }).map((c) => c.user_id)).toEqual(["p2"]);
  });

  it("lọc theo khoá và lớp phải khớp CÙNG một ngữ cảnh", () => {
    expect(filterContacts(all, { ...base, courseId: "c1" }).map((c) => c.user_id)).toEqual(["s1", "s3", "s4"]);
    expect(filterContacts(all, { ...base, courseId: "c1", classId: "k2" })).toEqual([]);
    expect(filterContacts(all, { ...base, classId: "k2" }).map((c) => c.user_id)).toEqual(["s2", "s4"]);
  });

  it("bộ lọc khoá/lớp không áp cho phụ huynh", () => {
    expect(filterContacts(all, { ...base, kind: "parent", courseId: "c1" })).toHaveLength(2);
  });
});

describe("countByKind", () => {
  it("đếm theo vai trên toàn danh bạ", () => {
    expect(countByKind(all)).toEqual({ student: 4, parent: 2 });
  });
});

describe("classOptionsForCourse", () => {
  const classes = [
    { id: "k1", name: "10A1", course_id: "c1" },
    { id: "k2", name: "Toán tư duy", course_id: null },
  ];
  it("tất cả khoá thì giữ mọi lớp, chọn khoá thì chỉ lớp của khoá đó", () => {
    expect(classOptionsForCourse(classes, ALL_FILTER)).toHaveLength(2);
    expect(classOptionsForCourse(classes, "c1").map((c) => c.id)).toEqual(["k1"]);
  });
});

describe("groupContacts", () => {
  it("gom theo khoá·lớp, lớp không gắn khoá, rồi 'Đã hoàn thành' ở cuối", () => {
    const groups = groupContacts([khanh, ha, an], "student");
    expect(groups.map((g) => g.title)).toEqual([
      "Python cơ bản · Lớp 10A1",
      "Lớp Toán tư duy (không gắn khoá)",
      "Đã hoàn thành",
    ]);
    expect(groups[2].items).toEqual([khanh]);
  });

  it("học viên nhiều nơi chỉ xuất hiện một lần, ở nhóm đầu, giữ thứ tự backend trong nhóm", () => {
    const groups = groupContacts([ha, multi, an], "student");
    const ids = groups.flatMap((g) => g.items.map((c) => c.user_id));
    expect(ids).toEqual(["s4", "s1", "s2"]);
    expect(groups[0].items.map((c) => c.user_id)).toEqual(["s4", "s1"]);
  });

  it("còn một khoá chưa hoàn thành thì không vào nhóm hoàn thành", () => {
    const mixed = student("s9", "Mix", [done, py10]);
    expect(groupContacts([mixed], "student").map((g) => g.title)).toEqual(["Python cơ bản · Lớp 10A1"]);
  });

  it("học viên không có ngữ cảnh vào nhóm 'Khác'; không có ai thì không có nhóm", () => {
    expect(groupContacts([student("s0", "Z", [])], "student").map((g) => g.title)).toEqual(["Khác"]);
    expect(groupContacts([], "student")).toEqual([]);
  });

  it("phụ huynh là một danh sách phẳng không tiêu đề", () => {
    const groups = groupContacts([binh, tam], "parent");
    expect(groups).toHaveLength(1);
    expect(groups[0].title).toBeNull();
  });

  it("không đổi tiêu đề khi tên lớp đã mở đầu bằng 'Lớp'", () => {
    const named = student("s8", "N", [ctx({ class_id: "k9", class_name: "Lớp Flutter K5" })]);
    expect(groupContacts([named], "student")[0].title).toBe("Lớp Flutter K5 (không gắn khoá)");
  });
});

describe("nhãn", () => {
  it("dòng phụ liệt kê đủ lớp và khoá, không lặp", () => {
    expect(contactSubtitle(multi)).toBe("10A1 · Python cơ bản · Toán tư duy");
    expect(contactSubtitle(tam)).toBe("Phụ huynh của Lê Minh Bảo, Lê Minh Châu");
  });

  it("nhãn vai trò: học viên theo lớp (hoặc khoá), phụ huynh theo tên con", () => {
    expect(contactRoleLabel(an)).toBe("Học viên · 10A1");
    expect(contactRoleLabel(khanh)).toBe("Học viên · Python cơ bản");
    expect(contactRoleLabel(student("s0", "Z", []))).toBe("Học viên");
    expect(contactRoleLabel(binh)).toBe("Phụ huynh của Nguyễn Văn An");
  });

  it("buildRoleLabelMap khoá theo user_id", () => {
    const map = buildRoleLabelMap([an, binh]);
    expect(map.get("s1")).toBe("Học viên · 10A1");
    expect(map.get("p1")).toBe("Phụ huynh của Nguyễn Văn An");
    expect(map.get("nobody")).toBeUndefined();
  });
});

describe("parentsOfStudent", () => {
  it("lấy phụ huynh có con trùng user_id học viên", () => {
    expect(parentsOfStudent(all, "s4").map((p) => p.user_id)).toEqual(["p2"]);
    expect(parentsOfStudent(all, "s2")).toEqual([]);
  });
});

describe("dòng gộp học viên + phụ huynh", () => {
  const withLan = [...all, lan];

  it("hiện ở cả hai tab", () => {
    expect(filterContacts(withLan, base).map((c) => c.user_id)).toContain("s6");
    expect(filterContacts(withLan, { ...base, kind: "parent" }).map((c) => c.user_id)).toEqual(["p1", "p2", "s6"]);
  });

  it("tab Phụ huynh bỏ qua bộ lọc khoá/lớp và tìm được theo tên con", () => {
    const parents = filterContacts(withLan, { ...base, kind: "parent", query: "van an", courseId: "zzz" });
    expect(parents.map((c) => c.user_id)).toEqual(["p1", "s6"]);
  });

  it("được đếm ở cả hai tab", () => {
    expect(countByKind(all)).toEqual({ student: 4, parent: 2 });
    expect(countByKind(withLan)).toEqual({ student: 5, parent: 3 });
  });

  it("là phụ huynh liên hệ được của con", () => {
    expect(parentsOfStudent(withLan, "s1").map((p) => p.user_id)).toEqual(["p1", "s6"]);
  });

  it("dòng phụ và nhãn vai trò: tab Phụ huynh nêu tên con, hộp thư gộp cả hai vai", () => {
    expect(contactSubtitle(lan)).toBe("10A1 · Python cơ bản");
    expect(contactSubtitle(lan, "parent")).toBe("Phụ huynh của Nguyễn Văn An");
    expect(contactRoleLabel(lan)).toBe("Học viên · 10A1 · Phụ huynh của Nguyễn Văn An");
  });
});
