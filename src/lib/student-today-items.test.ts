import { describe, expect, it } from "vitest";
import {
  buildStudentTodayItems,
  dueAssignments,
  dueTime,
  todayAssignmentItems,
  todayClassItems,
  todayLiveItems,
  upcomingClassItems,
  upcomingRange,
} from "@/lib/student-today-items";
import type { Assignment } from "@/services/livestream-classroom.service";
import type { LiveSession } from "@/services/live-session.service";
import type { TimetableEntry } from "@/types/class-schedule";

// Đồng hồ ghim: thứ Tư 02/12/2026, 15:00 giờ VN (08:00Z). `vnNow` là giờ tường VN, `realNow` là thời điểm thật.
const realNow = new Date("2026-12-02T08:00:00Z");
const vnNow = new Date(2026, 11, 2, 15, 0);

const entry = (over: Partial<TimetableEntry>): TimetableEntry => ({
  class_name: "Lớp ReactJS K12",
  class_id: "c1",
  day_of_week: 3,
  start_time: "19:00",
  end_time: "21:00",
  status: "scheduled",
  ...over,
});

const live = (over: Partial<LiveSession>): LiveSession => ({
  id: "l1",
  title: "Live hỏi đáp",
  description: "",
  host_id: "t1",
  class_id: "c1",
  room_name: "r",
  status: "scheduled",
  scheduled_at: "2026-12-02T15:00:00Z", // 22:00 VN
  scheduled_end_at: "2026-12-02T16:00:00Z",
  max_viewers: 0,
  is_recorded: false,
  settings: "",
  created_at: "2026-11-01T00:00:00Z",
  ...over,
});

const assignment = (over: Partial<Assignment>): Assignment => ({
  id: "a1",
  type: "code" as Assignment["type"],
  title: "Bài 1",
  description: "",
  difficulty: "medium" as Assignment["difficulty"],
  language: [],
  starter_code: "",
  time_limit: 2,
  memory_limit: 256,
  duration_minutes: 0,
  is_published: true,
  start_time: "2026-11-25T00:00:00Z",
  end_time: "2026-12-02T15:04:00Z", // 22:04 VN hôm nay
  show_in_recap: false,
  allow_late_submission: false,
  late_penalty_percent: 0,
  max_late_days: 0,
  grace_period_minutes: 0,
  created_at: "2026-11-25T00:00:00Z",
  my_submission: null,
  ...over,
});

describe("todayClassItems", () => {
  it("buổi học cụ thể hôm nay mang sessionId và trạng thái; buổi ngày khác bị bỏ", () => {
    const items = todayClassItems(
      [
        entry({ session_id: "s36", date: "2026-12-02", topic: "Buổi 36", room: "P.301" }),
        entry({ session_id: "s37", date: "2026-12-04" }),
      ],
      [],
      vnNow,
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "class", sessionId: "s36", sessionStatus: "scheduled", detail: "P.301" });
    expect(items[0].title).toContain("Lớp ReactJS K12");
    expect(items[0].start).toEqual(new Date(2026, 11, 2, 19, 0));
  });

  it("ghi chú của buổi bù (địa điểm giảng viên nhập) hiện cạnh phòng của lớp", () => {
    const items = todayClassItems(
      [entry({ session_id: "s38", date: "2026-12-02", room: "P.301", notes: "Địa điểm: Phòng A101" })],
      [],
      vnNow,
    );
    expect(items[0].detail).toBe("P.301 · Địa điểm: Phòng A101");
  });

  it("lịch lặp tuần rơi vào hôm nay vẫn hiện (không có sessionId), ngày đã huỷ thì không", () => {
    const weekly = entry({ schedule_id: "w1", effective_from: "2026-09-01", effective_until: "2026-12-31" });
    expect(todayClassItems([weekly], [], vnNow).map((i) => i.sessionId)).toEqual([undefined]);
    expect(todayClassItems([weekly], [{ schedule_id: "w1", date: "2026-12-02" }], vnNow)).toEqual([]);
  });
});

describe("todayLiveItems", () => {
  it("chỉ lấy buổi live hôm nay theo giờ VN, bỏ buổi huỷ", () => {
    const items = todayLiveItems(
      [live({}), live({ id: "l2", status: "cancelled" }), live({ id: "l3", scheduled_at: "2026-12-03T12:00:00Z" })],
      vnNow,
    );
    expect(items.map((i) => i.id)).toEqual(["live-l1"]);
    expect(items[0].start).toEqual(new Date(2026, 11, 2, 22, 0));
  });

  it("dòng live ghi tên lớp (như dòng buổi học), kèm phòng nếu có; backend cũ không có tên lớp thì bỏ", () => {
    expect(todayLiveItems([live({ class_name: "QA-DM Lớp K1" })], vnNow)[0].detail).toBe("QA-DM Lớp K1");
    expect(todayLiveItems([live({ class_name: "QA-DM Lớp K1", location: "P.201" })], vnNow)[0].detail).toBe("QA-DM Lớp K1 · P.201");
    expect(todayLiveItems([live({})], vnNow)[0].detail).toBeUndefined();
  });
});

describe("dueAssignments / todayAssignmentItems", () => {
  const list = [
    assignment({ id: "later", end_time: "2026-12-11T15:04:00Z" }),
    assignment({ id: "today" }),
    assignment({ id: "done", my_submission: { id: "s", status: "submitted" } }),
    assignment({ id: "closed", end_time: "2026-11-30T00:00:00Z" }),
    assignment({ id: "late", end_time: "2026-12-01T15:54:00Z", allow_late_submission: true, max_late_days: 3 }),
    assignment({ id: "draft", is_published: false }),
  ];

  it("chỉ bài đang mở chưa nộp, sắp theo hạn", () => {
    expect(dueAssignments(list, realNow).map((a) => a.id)).toEqual(["late", "today", "later"]);
  });

  it("khối Hôm nay: bài hạn hôm nay + bài quá hạn còn nộp muộn", () => {
    const items = todayAssignmentItems(list, realNow, vnNow);
    expect(items.map((i) => [i.id, i.overdue])).toEqual([
      ["assignment-late", true],
      ["assignment-today", false],
    ]);
    expect(items[1].start).toEqual(new Date(2026, 11, 2, 22, 4));
  });

  it("end_time hỏng hoặc vắng: xếp cuối danh sách cần làm, không vào khối Hôm nay, không ném lỗi", () => {
    const withBad = [assignment({ id: "bad", end_time: "not-a-date" }), assignment({ id: "none", end_time: undefined }), ...list];
    expect(dueAssignments(withBad, realNow).map((a) => a.id)).toEqual(["late", "today", "later", "bad", "none"]);
    expect(todayAssignmentItems(withBad, realNow, vnNow).map((i) => i.id)).toEqual(["assignment-late", "assignment-today"]);
    expect(dueTime({ end_time: "not-a-date" })).toBeNull();
  });

  it("được duyệt gia hạn riêng: hạn của học viên là hạn riêng (sắp xếp, khối Hôm nay, nhãn hạn)", () => {
    // Hạn chung đã qua hôm qua, hạn riêng 22:04 hôm nay: không còn "quá hạn", rơi vào khối Hôm nay theo hạn riêng.
    const extended = assignment({ id: "ext", end_time: "2026-12-01T10:00:00Z", effective_end_time: "2026-12-02T15:04:00Z", has_extension: true });
    expect(dueTime(extended)).toBe(Date.parse("2026-12-02T15:04:00Z"));
    const items = todayAssignmentItems([extended], realNow, vnNow);
    expect(items.map((i) => [i.id, i.overdue])).toEqual([["assignment-ext", false]]);
    expect(items[0].start).toEqual(new Date(2026, 11, 2, 22, 4));
    expect(dueAssignments([assignment({ id: "later", end_time: "2026-12-05T15:00:00Z" }), extended], realNow).map((a) => a.id)).toEqual(["ext", "later"]);
  });
});

describe("buildStudentTodayItems", () => {
  it("theo giờ, bài quá hạn xuống cuối để không che buổi học", () => {
    const classes = todayClassItems([entry({ session_id: "s36", date: "2026-12-02" })], [], vnNow);
    const lives = todayLiveItems([live({})], vnNow);
    const due = todayAssignmentItems(
      [assignment({ id: "today" }), assignment({ id: "late", end_time: "2026-12-01T15:54:00Z", allow_late_submission: true, max_late_days: 3 })],
      realNow,
      vnNow,
    );
    expect(buildStudentTodayItems({ classes, lives, assignments: due }).map((i) => i.id)).toEqual([
      "class-session-s36",
      "live-l1",
      "assignment-today",
      "assignment-late",
    ]);
  });
});

describe("upcomingClassItems", () => {
  it("từ bây giờ tới 7 ngày: có buổi tối nay chưa kết thúc, bỏ buổi đã xong và buổi quá 7 ngày", () => {
    const items = upcomingClassItems(
      [
        entry({ session_id: "today", date: "2026-12-02" }),
        entry({ session_id: "fri", date: "2026-12-04", topic: "Buổi 37" }),
        entry({ session_id: "mon", date: "2026-12-07" }),
        entry({ session_id: "done", date: "2026-12-03", status: "completed" }),
        entry({ session_id: "far", date: "2026-12-10" }),
      ],
      [],
      vnNow,
    );
    expect(items.map((i) => i.id)).toEqual(["class-session-today", "class-session-fri", "class-session-mon"]);
  });

  it("buổi hôm nay đã kết thúc không còn là buổi sắp tới", () => {
    const evening = new Date(2026, 11, 2, 23, 0);
    expect(upcomingClassItems([entry({ session_id: "today", date: "2026-12-02" })], [], evening)).toEqual([]);
  });

  it("khoảng tải gồm hôm nay tới +7 ngày", () => {
    expect(upcomingRange(vnNow)).toEqual({ from: "2026-12-02", to: "2026-12-09" });
  });
});

describe("phòng live của buổi lớp", () => {
  it("buổi lớp hôm nay mang phòng khi backend trả livestream_session_id; không trả thì room vắng", () => {
    const withRoom = todayClassItems(
      [entry({ session_id: "s1", date: "2026-12-02", livestream_session_id: "room-1", livestream_status: "live" })],
      [],
      vnNow,
    );
    expect(withRoom[0].room).toEqual({ sessionId: "room-1", status: "live" });
    const without = todayClassItems([entry({ session_id: "s1", date: "2026-12-02" })], [], vnNow);
    expect(without[0].room).toBeUndefined();
  });

  it("buổi live trùng phòng đã gắn vào buổi lớp bị bỏ khỏi danh sách live (không hiện hai dòng cho một buổi)", () => {
    const sessions = [live({ id: "room-1", scheduled_at: "2026-12-02T12:00:00Z" }), live({ id: "other", scheduled_at: "2026-12-02T15:00:00Z" })];
    expect(todayLiveItems(sessions, vnNow).map((i) => i.id)).toEqual(["live-room-1", "live-other"]);
    expect(todayLiveItems(sessions, vnNow, new Set(["room-1"])).map((i) => i.id)).toEqual(["live-other"]);
  });
});

