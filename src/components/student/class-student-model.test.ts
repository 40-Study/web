import { describe, expect, it } from "vitest";
import type { Assignment } from "@/services/livestream-classroom.service";
import type { LiveSession } from "@/services/live-session.service";
import type { SessionAttendance } from "@/services/session.service";
import type { EnrolledCourse } from "@/types/course";
import type { TimetableEntry } from "@/types/class-schedule";
import {
  buildStudentClassRefs,
  classActiveLives,
  classAttendances,
  classUpcomingSessions,
  groupClassAssignments,
  classCourseTitle,
  sessionRoomEntry,
  sessionStartLabel,
  sessionTitleInClass,
} from "./class-student-model";

// 15:00 thứ Tư 02/12/2026 giờ VN (giờ tường) và thời điểm thật tương ứng.
const vnNow = new Date(2026, 11, 2, 15, 0);
const realNow = new Date("2026-12-02T08:00:00Z");

const course = (id: string, over: Partial<EnrolledCourse> = {}) => ({ id, title: `Khoá ${id}`, slug: id, deliveryMode: "cohort", ...over }) as EnrolledCourse;

const entry = (over: Partial<TimetableEntry>): TimetableEntry => ({
  class_name: "Lớp A",
  class_id: "A",
  day_of_week: 3,
  start_time: "19:00",
  end_time: "21:00",
  status: "scheduled",
  ...over,
});

const assignment = (over: Partial<Assignment>): Assignment =>
  ({
    id: "x",
    title: "Bài",
    class_id: "A",
    is_published: true,
    start_time: "2026-11-25T00:00:00Z",
    end_time: "2026-12-05T10:00:00Z",
    allow_late_submission: false,
    max_late_days: 0,
    grace_period_minutes: 0,
    my_submission: null,
    ...over,
  }) as Assignment;

describe("buildStudentClassRefs", () => {
  const item = (class_id: string, class_name: string, over: Record<string, unknown> = {}) => ({
    class_id,
    class_name,
    status: "active",
    is_ended: false,
    course_id: null,
    course_title: null,
    ...over,
  });

  it("hiện mọi lớp: lớp không gắn khoá và hai lớp cùng khoá; lớp đang học trước lớp đã kết thúc", () => {
    const refs = buildStudentClassRefs(
      [
        item("K1", "Lớp Python K3", { is_ended: true, course_id: "c1", course_title: "Khoá c1" }),
        item("K2", "Lớp ReactJS K12", { course_id: "c2", course_title: "Khoá c2" }),
        item("K3", "Lớp ReactJS K13", { course_id: "c2", course_title: "Khoá c2" }),
        item("K4", "Lớp danh bạ"),
      ],
      [course("c1"), course("c2")],
    );
    expect(refs.map((r) => [r.classId, r.className, r.isEnded, r.course?.id ?? null])).toEqual([
      ["K4", "Lớp danh bạ", false, null],
      ["K2", "Lớp ReactJS K12", false, "c2"],
      ["K3", "Lớp ReactJS K13", false, "c2"],
      ["K1", "Lớp Python K3", true, "c1"],
    ]);
  });

  it("lớp không gắn khoá không có khoá; khoá không còn ghi danh vẫn giữ tên khoá của backend", () => {
    const [free, orphan] = buildStudentClassRefs(
      [item("A", "Lớp A"), item("B", "Lớp B", { course_id: "gone", course_title: "Khoá đã hết hạn" })],
      [course("c1")],
    );
    expect(classCourseTitle(free)).toBeUndefined();
    expect(orphan.course).toBeUndefined();
    expect(classCourseTitle(orphan)).toBe("Khoá đã hết hạn");
  });

  it("lớp trùng id chỉ hiện một lần; tên lớp rỗng lấy tên khoá", () => {
    const refs = buildStudentClassRefs(
      [item("K1", "Lớp A"), item("K1", "Lớp A"), item("K2", "  ", { course_id: "c1", course_title: "Khoá c1" })],
      [course("c1")],
    );
    expect(refs.map((r) => [r.classId, r.className])).toEqual([
      ["K2", "Khoá c1"],
      ["K1", "Lớp A"],
    ]);
  });

  it("lớp của trung tâm hết hạn phí sàn vẫn nằm trong danh sách, đánh dấu tạm khoá", () => {
    const refs = buildStudentClassRefs([item("K1", "Lớp A", { partner_locked: true }), item("K2", "Lớp B")], []);
    expect(refs.map((r) => [r.classId, r.partnerLocked])).toEqual([
      ["K1", true],
      ["K2", false],
    ]);
  });
});

describe("classUpcomingSessions", () => {
  it("chỉ buổi của lớp; buổi hôm nay chưa xong rồi các ngày sau", () => {
    const entries = [
      entry({ session_id: "s1", date: "2026-12-02" }),
      entry({ session_id: "s0", date: "2026-12-02", start_time: "08:00", end_time: "10:00" }),
      entry({ session_id: "s2", date: "2026-12-04" }),
      entry({ session_id: "b1", class_id: "B", class_name: "Lớp B", date: "2026-12-03" }),
    ];
    const items = classUpcomingSessions(entries, [], "A", vnNow);
    expect(items.map((s) => [s.start.getDate(), s.start.getHours()])).toEqual([
      [2, 19],
      [4, 19],
    ]);
  });
});

describe("groupClassAssignments", () => {
  it("chia cần làm / đã nộp / chưa mở / đã đóng, chỉ bài của lớp", () => {
    const list = [
      assignment({ id: "todo" }),
      assignment({ id: "done", my_submission: { id: "s", status: "submitted" } }),
      assignment({ id: "soon", start_time: "2026-12-10T00:00:00Z", end_time: "2026-12-20T00:00:00Z" }),
      assignment({ id: "closed", end_time: "2026-11-30T00:00:00Z" }),
      assignment({ id: "draft", is_published: false }),
      assignment({ id: "other", class_id: "B" }),
    ];
    const g = groupClassAssignments(list, "A", realNow);
    expect([g.todo, g.submitted, g.upcoming, g.closed].map((xs) => xs.map((a) => a.id))).toEqual([["todo"], ["done"], ["soon"], ["closed"]]);
  });
});

describe("classActiveLives / classAttendances", () => {
  it("live: đang diễn ra trước, rồi sắp tới theo giờ; bỏ buổi đã kết thúc, đã huỷ, lớp khác", () => {
    const s = (id: string, status: string, scheduled_at: string, class_id = "A") => ({ id, status, scheduled_at, class_id, created_at: "" }) as LiveSession;
    const out = classActiveLives(
      [s("late", "scheduled", "2026-12-05T10:00:00Z"), s("early", "scheduled", "2026-12-03T10:00:00Z"), s("now", "live", "2026-12-02T07:00:00Z"), s("old", "ended", "2026-12-01T00:00:00Z"), s("x", "cancelled", "2026-12-03T00:00:00Z"), s("b", "live", "2026-12-02T07:00:00Z", "B")],
      "A",
    );
    expect(out.map((x) => x.id)).toEqual(["now", "early", "late"]);
  });

  it("API trả data null (lớp chưa có buổi live) không làm sập trang lớp", () => {
    expect(classActiveLives(null as unknown as LiveSession[], "A")).toEqual([]);
  });

  const att = (id: string, class_name?: string, class_id?: string) =>
    ({ id, class_name, class_id, session_id: id, student_id: "u", status: "present" }) as SessionAttendance;

  it("backend cũ (không có class_id): khớp theo tên lớp (bỏ khoảng trắng), bản ghi không có tên lớp không gán", () => {
    expect(classAttendances([att("1", " Lớp A "), att("2", "Lớp B"), att("3")], { classId: "A", className: "Lớp A" }).map((x) => x.id)).toEqual(["1"]);
  });

  it("hai lớp trùng tên: có class_id thì chỉ lấy bản ghi của đúng lớp", () => {
    const list = [att("mine", "Lớp ReactJS K12", "A"), att("other", "Lớp ReactJS K12", "Z"), att("legacy", "Lớp ReactJS K12")];
    expect(classAttendances(list, { classId: "A", className: "Lớp ReactJS K12" }).map((x) => x.id)).toEqual(["mine", "legacy"]);
    expect(classAttendances(list, { classId: "Z", className: "Lớp ReactJS K12" }).map((x) => x.id)).toEqual(["other", "legacy"]);
  });
});

describe("sessionTitleInClass", () => {
  it("bỏ tiền tố tên lớp, giữ chủ đề buổi; tiêu đề khác giữ nguyên", () => {
    expect(sessionTitleInClass("Lớp A: Buổi 14: Widget tree", "Lớp A")).toBe("Buổi 14: Widget tree");
    expect(sessionTitleInClass("Lớp A", "Lớp A")).toBe("Lớp A");
  });
});

describe("sessionStartLabel", () => {
  const start = new Date(2026, 11, 2, 19, 0);
  const end = new Date(2026, 11, 2, 21, 0);

  it("đếm ngược trong 24 giờ, xa hơn thì 'Chưa tới giờ'", () => {
    expect(sessionStartLabel(start, end, new Date(2026, 11, 2, 15, 0))).toBe("Bắt đầu sau 4 giờ");
    expect(sessionStartLabel(start, end, new Date(2026, 11, 2, 18, 50))).toBe("Bắt đầu sau 10 phút");
    expect(sessionStartLabel(start, end, new Date(2026, 11, 1, 10, 0))).toBe("Chưa tới giờ");
  });

  it("đang diễn ra / đã kết thúc", () => {
    expect(sessionStartLabel(start, end, new Date(2026, 11, 2, 19, 30))).toBe("Đang diễn ra");
    expect(sessionStartLabel(start, end, new Date(2026, 11, 2, 21, 0))).toBe("Buổi đã kết thúc");
  });
});

describe("sessionRoomEntry", () => {
  const start = new Date(2026, 11, 2, 19, 0);
  const end = new Date(2026, 11, 2, 21, 0);
  const room = { sessionId: "r1", status: "scheduled" };

  it("chỉ vào được từ 15 phút trước giờ tới 15 phút sau giờ kết thúc", () => {
    expect(sessionRoomEntry({ room, start, end }, new Date(2026, 11, 2, 18, 44)).kind).toBe("opens-at");
    expect(sessionRoomEntry({ room, start, end }, new Date(2026, 11, 2, 18, 45)).kind).toBe("join");
    expect(sessionRoomEntry({ room, start, end }, new Date(2026, 11, 2, 21, 15)).kind).toBe("join");
    expect(sessionRoomEntry({ room, start, end }, new Date(2026, 11, 2, 21, 16)).kind).toBe("none");
  });

  it("buổi chưa có phòng thì không bao giờ có nút vào phòng", () => {
    expect(sessionRoomEntry({ room: undefined, start, end }, new Date(2026, 11, 2, 19, 30)).kind).toBe("none");
  });
});
