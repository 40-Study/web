import { describe, expect, it } from "vitest";
import {
  assignmentKindLabel,
  classifyForStudent,
  countByTab,
  dueGroupOf,
  filterAssignments,
  groupTodoByDue,
  parseAssignmentTab,
  sortForTab,
  todoSummary,
  type StudentAssignment,
} from "./student-assignment-grouping";

// 10:00 giờ VN, thứ Tư 02/12/2026.
const NOW = new Date("2026-12-02T03:00:00Z");

let seq = 0;
const make = (over: Partial<StudentAssignment> = {}): StudentAssignment => ({
  id: `a${++seq}`,
  type: "homework",
  title: `Bài ${seq}`,
  description: "",
  difficulty: "easy",
  language: [],
  starter_code: "",
  time_limit: 0,
  memory_limit: 0,
  duration_minutes: 0,
  is_published: true,
  show_in_recap: false,
  allow_late_submission: false,
  late_penalty_percent: 0,
  max_late_days: 0,
  grace_period_minutes: 0,
  created_at: "2026-11-01T00:00:00Z",
  ...over,
});
const c = (over: Partial<StudentAssignment> = {}) => classifyForStudent(make(over), NOW);
// Hạn tại 22:00 giờ VN của ngày cách hôm nay `d` ngày.
const dueIn = (d: number, hhmm = "22:00") => {
  const day = new Date(Date.UTC(2026, 11, 2 + d)).toISOString().slice(0, 10);
  return `${day}T${hhmm}:00+07:00`;
};

describe("parseAssignmentTab", () => {
  it("giá trị hợp lệ giữ nguyên; vắng hoặc lạ -> Cần làm", () => {
    expect(parseAssignmentTab("submitted")).toBe("submitted");
    expect(parseAssignmentTab("closed")).toBe("closed");
    expect(parseAssignmentTab(null)).toBe("todo");
    expect(parseAssignmentTab("all")).toBe("todo");
  });
});

describe("classifyForStudent: mỗi bài đúng một tab", () => {
  it("còn nhận bài và chưa nộp -> Cần làm; kể cả đã quá hạn nhưng còn nộp muộn", () => {
    expect(c({ end_time: dueIn(3) }).tab).toBe("todo");
    const late = c({ end_time: dueIn(-1), allow_late_submission: true, max_late_days: 3 });
    expect(late.tab).toBe("todo");
    expect(late.pastDue).toBe(true);
  });

  it("đã nộp -> Đã nộp, kể cả khi bài đã đóng; bài đã đóng chưa nộp -> Đã đóng", () => {
    const sub = { id: "s1", status: "submitted", submitted_at: "2026-11-30T10:00:00Z" };
    expect(c({ end_time: dueIn(3), my_submission: sub }).tab).toBe("submitted");
    expect(c({ end_time: dueIn(-10), my_submission: sub }).tab).toBe("submitted");
    expect(c({ end_time: dueIn(-10) }).tab).toBe("closed");
  });

  it("chưa công bố hoặc chưa tới giờ mở -> Chưa mở", () => {
    expect(c({ is_published: false, end_time: dueIn(3) }).tab).toBe("upcoming");
    expect(c({ start_time: dueIn(1), end_time: dueIn(5) }).tab).toBe("upcoming");
  });

  it("đếm theo tab cộng lại bằng tổng số bài", () => {
    const list = [c({ end_time: dueIn(1) }), c({ end_time: dueIn(2) }), c({ end_time: dueIn(-9) }), c({ is_published: false })];
    expect(countByTab(list)).toEqual({ todo: 2, submitted: 0, upcoming: 1, closed: 1 });
  });
});

describe("dueGroupOf / groupTodoByDue", () => {
  it("quá hạn, hôm nay (theo ngày VN), 7 ngày tới, sau đó; không hạn -> Sau đó", () => {
    const overdue = c({ end_time: dueIn(-1), allow_late_submission: true, max_late_days: 3 });
    expect(dueGroupOf(overdue, NOW)).toBe("overdue");
    expect(dueGroupOf(c({ end_time: dueIn(0, "23:30") }), NOW)).toBe("today");
    expect(dueGroupOf(c({ end_time: dueIn(1) }), NOW)).toBe("week");
    expect(dueGroupOf(c({ end_time: dueIn(8) }), NOW)).toBe("later");
    expect(dueGroupOf(c({ end_time: undefined }), NOW)).toBe("later");
  });

  it("'Tuần này' là tuần lịch (thứ Hai đến Chủ nhật, giờ VN) sau hôm nay, không phải 7 ngày trượt", () => {
    // NOW là thứ Tư 02/12/2026: thứ Năm 03 đến Chủ nhật 06 là tuần này; thứ Hai 07 trở đi là sau đó.
    expect(dueGroupOf(c({ end_time: dueIn(4) }), NOW)).toBe("week"); // Chủ nhật 06/12 22:00
    expect(dueGroupOf(c({ end_time: dueIn(5) }), NOW)).toBe("later"); // Thứ Hai 07/12
    expect(dueGroupOf(c({ end_time: dueIn(7) }), NOW)).toBe("later"); // thứ Tư tuần sau
    // Chủ nhật: không còn ngày nào của tuần này sau hôm nay, thứ Hai tới đã là 'sau đó'.
    const sunday = new Date("2026-12-06T03:00:00Z");
    const next = classifyForStudent(make({ end_time: "2026-12-07T22:00:00+07:00" }), sunday);
    expect(dueGroupOf(next, sunday)).toBe("later");
  });

  it("hạn đúng 00:00 ngày mai là hết hôm nay -> 'Hôm nay'; 00:01 thì sang ngày mai", () => {
    expect(dueGroupOf(c({ end_time: "2026-12-03T00:00:00+07:00" }), NOW)).toBe("today");
    expect(dueGroupOf(c({ end_time: "2026-12-03T00:01:00+07:00" }), NOW)).toBe("week");
    // 00:00 Chủ nhật là hết thứ Bảy -> vẫn trong tuần này; 00:00 thứ Hai là hết Chủ nhật -> vẫn trong tuần này.
    expect(dueGroupOf(c({ end_time: "2026-12-07T00:00:00+07:00" }), NOW)).toBe("week");
    expect(dueGroupOf(c({ end_time: "2026-12-07T00:01:00+07:00" }), NOW)).toBe("later");
  });

  it("hạn hôm nay đã qua giờ nhưng nằm trong ân hạn vẫn là 'Hôm nay', không phải quá hạn", () => {
    // Hạn 08:00 hôm nay, ân hạn 4 giờ -> 10:00 giờ VN vẫn trong ân hạn.
    const inGrace = c({ end_time: dueIn(0, "08:00"), grace_period_minutes: 240 });
    expect(inGrace.pastDue).toBe(false);
    expect(dueGroupOf(inGrace, NOW)).toBe("today");
  });

  it("hạn 23:45 VN: lúc 23:30 VN (16:30 UTC) còn là hôm nay, lúc 00:30 VN hôm sau là quá hạn", () => {
    const item = make({ end_time: "2026-12-02T23:45:00+07:00", allow_late_submission: true, max_late_days: 2 });
    const late = new Date("2026-12-02T16:30:00Z");
    expect(dueGroupOf(classifyForStudent(item, late), late)).toBe("today");
    const nextDay = new Date("2026-12-02T17:30:00Z"); // 00:30 ngày 03/12 giờ VN
    expect(dueGroupOf(classifyForStudent(item, nextDay), nextDay)).toBe("overdue");
  });

  it("nhóm theo thứ tự Quá hạn, Hôm nay, Tuần này, Sau đó; bỏ nhóm rỗng; trong nhóm hạn gần trước", () => {
    const a = c({ title: "xa", end_time: dueIn(20) });
    const b = c({ title: "cuối tuần", end_time: dueIn(3) });
    const d = c({ title: "tuần này", end_time: dueIn(2) });
    const e = c({ title: "quá hạn", end_time: dueIn(-1), allow_late_submission: true, max_late_days: 3 });
    const groups = groupTodoByDue([a, b, d, e], NOW);
    expect(groups.map((g) => g.key)).toEqual(["overdue", "week", "later"]);
    expect(groups[1].items.map((x) => x.item.title)).toEqual(["tuần này", "cuối tuần"]);
  });
});

describe("sortForTab", () => {
  it("đã nộp: mới nộp trước; đã đóng: mới đóng trước; chưa mở: mở sớm trước", () => {
    const sub = (at: string) => ({ id: "s", status: "submitted", submitted_at: at });
    const old = c({ title: "cũ", my_submission: sub("2026-11-01T00:00:00Z") });
    const recent = c({ title: "mới", my_submission: sub("2026-11-30T00:00:00Z") });
    expect(sortForTab([old, recent], "submitted").map((x) => x.item.title)).toEqual(["mới", "cũ"]);

    const closedOld = c({ title: "đóng cũ", end_time: dueIn(-30) });
    const closedNew = c({ title: "đóng mới", end_time: dueIn(-10) });
    expect(sortForTab([closedOld, closedNew], "closed").map((x) => x.item.title)).toEqual(["đóng mới", "đóng cũ"]);

    const later = c({ title: "mở muộn", start_time: dueIn(9), end_time: dueIn(12) });
    const sooner = c({ title: "mở sớm", start_time: dueIn(2), end_time: dueIn(5) });
    expect(sortForTab([later, sooner], "upcoming").map((x) => x.item.title)).toEqual(["mở sớm", "mở muộn"]);
  });

  it("cần làm: bài không hạn xuống cuối", () => {
    const none = c({ title: "không hạn" });
    const soon = c({ title: "sắp hạn", end_time: dueIn(1) });
    expect(sortForTab([none, soon], "todo").map((x) => x.item.title)).toEqual(["sắp hạn", "không hạn"]);
  });
});

describe("filterAssignments", () => {
  const names: Record<string, string> = { k1: "Lớp ReactJS K12", k2: "Lập trình Python" };
  const classNameOf = (a: StudentAssignment) => (a.class_id ? names[a.class_id] : undefined);
  const list = [
    c({ title: "Bài về useEffect", class_id: "k1" }),
    c({ title: "Vòng lặp for", class_id: "k2" }),
    c({ title: "Bài không lớp" }),
  ];

  it("lọc theo lớp; '' là mọi lớp", () => {
    expect(filterAssignments(list, { classId: "k2", classNameOf })).toHaveLength(1);
    expect(filterAssignments(list, { classId: "", classNameOf })).toHaveLength(3);
  });

  it("tìm không dấu, không phân biệt hoa thường, theo tên bài hoặc tên lớp; không khớp -> rỗng", () => {
    expect(filterAssignments(list, { query: "vong lap", classNameOf }).map((x) => x.item.title)).toEqual(["Vòng lặp for"]);
    expect(filterAssignments(list, { query: "REACTJS", classNameOf }).map((x) => x.item.title)).toEqual(["Bài về useEffect"]);
    expect(filterAssignments(list, { query: "lap trinh", classNameOf })).toHaveLength(1);
    expect(filterAssignments(list, { query: "zzz", classNameOf })).toHaveLength(0);
  });

  it("bài không có tên lớp vẫn tìm được theo tên bài, không bao giờ khớp theo id lớp", () => {
    expect(filterAssignments(list, { query: "không lớp", classNameOf })).toHaveLength(1);
    expect(filterAssignments(list, { query: "k2", classNameOf })).toHaveLength(0);
  });
});

describe("todoSummary", () => {
  it("ghi số bài cần làm và số quá hạn; không có việc thì nói rõ", () => {
    const overdue = c({ end_time: dueIn(-1), allow_late_submission: true, max_late_days: 3 });
    expect(todoSummary([c({ end_time: dueIn(1) }), c({ end_time: dueIn(2) }), overdue])).toBe("3 bài cần làm · 1 quá hạn còn nộp muộn");
    expect(todoSummary([c({ end_time: dueIn(1) })])).toBe("1 bài cần làm");
    expect(todoSummary([c({ end_time: dueIn(-30) })])).toBe("Bạn không có bài tập nào cần làm.");
  });
});

describe("assignmentKindLabel", () => {
  it("json = trắc nghiệm, text = tự luận, còn lại là code kèm ngôn ngữ (gọn khi nhiều ngôn ngữ)", () => {
    expect(assignmentKindLabel({ type: "homework", language: ["json"] })).toBe("Trắc nghiệm");
    expect(assignmentKindLabel({ type: "homework", language: ["text"] })).toBe("Tự luận");
    expect(assignmentKindLabel({ type: "homework", language: ["python"] })).toBe("Code · python");
    expect(assignmentKindLabel({ type: "homework", language: ["python", "cpp", "java", "sql"] })).toBe("Code · python, cpp +2");
    expect(assignmentKindLabel({ type: "project", language: ["javascript"] })).toBe("Dự án · Code · javascript");
    expect(assignmentKindLabel({ type: "homework", language: [] })).toBe("Bài tập");
  });

  it("bài tạo trong phòng live: language rỗng nhưng starter_code khai báo loại câu hỏi", () => {
    expect(assignmentKindLabel({ type: "homework", language: [], starter_code: '{"type":"multiple_choice"}' })).toBe("Trắc nghiệm");
    expect(assignmentKindLabel({ type: "homework", language: [], starter_code: '{"type":"essay","prompt":"x"}' })).toBe("Tự luận");
    expect(assignmentKindLabel({ type: "project", language: [], starter_code: '{"type":"essay"}' })).toBe("Dự án · Tự luận");
    // starter_code ưu tiên hơn language; JSON hỏng hoặc là code thường thì rơi về language.
    expect(assignmentKindLabel({ type: "homework", language: ["python"], starter_code: '{"type":"essay"}' })).toBe("Tự luận");
    expect(assignmentKindLabel({ type: "homework", language: ["python"], starter_code: "{không phải json" })).toBe("Code · python");
    expect(assignmentKindLabel({ type: "homework", language: [], starter_code: "print(1)" })).toBe("Bài tập");
  });
});

describe("gia hạn riêng trong nhóm hạn", () => {
  it("sắp và nhóm theo hạn riêng, bài hết hạn chung nhưng còn hạn riêng vẫn ở tab Cần làm", () => {
    const extended = c({ title: "Có gia hạn", end_time: "2026-11-20T10:00:00Z", effective_end_time: "2026-12-02T14:00:00Z", has_extension: true });
    const plain = c({ title: "Không gia hạn", end_time: "2026-12-03T10:00:00Z" });
    expect(extended.tab).toBe("todo");
    expect(dueGroupOf(extended, NOW)).toBe("today");
    expect(sortForTab([plain, extended], "todo").map((x) => x.item.title)).toEqual(["Có gia hạn", "Không gia hạn"]);
  });
});
