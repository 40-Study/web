/**
 * Khối "Hôm nay" của học viên: nút theo trạng thái (Check-in trong cửa sổ quanh giờ học, Check-out sau khi vào lớp,
 * "Đã điểm danh" khi xong; "Vào phòng" theo quy tắc chung liveRoomEntry; Làm bài cho bài đến hạn), thẻ trống ở trang chủ.
 * Đồng hồ ghim bằng fake timers.
 */
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assignment, query, session, type Src } from "./student-today-widget.test-fixtures";

let timetable: Src;
let live: Src;
let assignments: Src;
let attendances: Src;

vi.mock("@/hooks/queries/use-class-schedule", () => ({ useMyTimetableEntries: () => query(timetable) }));
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useLiveSessions: () => query(live) }));
vi.mock("@/hooks/queries/use-my-assignment-list", () => ({ useMyAssignmentList: () => query(assignments) }));
vi.mock("@/hooks/queries/use-sessions", () => ({
  useMyAttendances: () => query(attendances),
  useCheckIn: () => ({ mutate: vi.fn(), isPending: false }),
  useCheckOut: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { StudentTodayWidget } from "./student-today-widget";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  timetable = { data: { entries: [session()], cancelled: [] } };
  live = { data: { sessions: [] } };
  assignments = { data: [] };
  attendances = { data: { attendances: [] } };
});
afterEach(() => vi.useRealTimers());

describe("StudentTodayWidget", () => {
  it("trước cửa sổ check-in: hiện giờ mở, chưa có nút Check-in", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z")); // 15:00 VN
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText(/Lớp ReactJS K12/)).toBeTruthy();
    expect(screen.getByText("Mở check-in lúc 18:30")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check-in" })).toBeNull();
  });

  it("trong cửa sổ: nút Check-in cao 44px trên mobile", () => {
    vi.setSystemTime(new Date("2026-12-02T11:45:00Z")); // 18:45 VN
    render(<StudentTodayWidget showEmpty />);
    const button = screen.getByRole("button", { name: "Check-in" });
    expect(button.parentElement?.className).toContain("[&_button]:min-h-[44px]");
  });

  it("qua giờ kết thúc, chưa check-in: nút 'Check-in (muộn)' (cùng cửa sổ với trang Chuyên cần)", () => {
    vi.setSystemTime(new Date("2026-12-02T14:30:00Z")); // 21:30 VN
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByRole("button", { name: "Check-in (muộn)" })).toBeTruthy();
  });

  it("đã check-in: nút Check-out", () => {
    vi.setSystemTime(new Date("2026-12-02T12:30:00Z")); // 19:30 VN
    attendances = { data: { attendances: [{ session_id: "s36", check_in_time: "2026-12-02T12:01:00Z" }] } };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByRole("button", { name: "Check-out" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check-in" })).toBeNull();
  });

  it("đã check-out: 'Đã điểm danh', không còn nút", () => {
    vi.setSystemTime(new Date("2026-12-02T14:30:00Z")); // 21:30 VN
    attendances = {
      data: { attendances: [{ session_id: "s36", check_in_time: "2026-12-02T12:01:00Z", check_out_time: "2026-12-02T14:00:00Z" }] },
    };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText("Đã điểm danh")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("buổi live đang diễn ra: 'Vào phòng' trỏ tới phòng; bài hạn hôm nay: 'Làm bài' với 'Hạn 22:04'", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    live = {
      data: {
        sessions: [{ id: "l1", title: "Ôn tập", status: "live", class_id: "c1", scheduled_at: "2026-12-02T07:30:00Z", scheduled_end_at: "2026-12-02T09:00:00Z", created_at: "" }],
      },
    };
    assignments = { data: [assignment()] };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByRole("link", { name: "Vào phòng" }).getAttribute("href")).toBe("/rooms/l1");
    expect(screen.queryByText("Chờ giáo viên bắt đầu")).toBeNull();
    expect(screen.getByText("Hạn 22:04")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Làm bài" }).getAttribute("href")).toBe("/my-assignments");
    expect(screen.getByRole("link", { name: "Làm bài" }).className).toContain("min-h-[44px]");
    expect(screen.getByText("2 mục")).toBeTruthy();
  });

  // Backend cấp token cho buổi scheduled từ T-15 (checkJoinable), nên buổi đã tới giờ mà giáo viên chưa bấm bắt đầu vẫn
  // có lối vào, kèm "Chờ giáo viên bắt đầu" (trước đây khối này chỉ hiện nút khi live, lệch với thẻ buổi live).
  it("buổi live còn 'scheduled' đã tới cửa sổ T-15: 'Vào phòng' + 'Chờ giáo viên bắt đầu'", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    live = {
      data: {
        sessions: [{ id: "l2", title: "Chưa mở", status: "scheduled", class_id: "c1", scheduled_at: "2026-12-02T07:30:00Z", scheduled_end_at: "2026-12-02T09:00:00Z", created_at: "" }],
      },
    };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText(/Chưa mở/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Vào phòng" }).getAttribute("href")).toBe("/rooms/l2");
    expect(screen.getByText("Chờ giáo viên bắt đầu")).toBeTruthy();
  });

  it("buổi live 'scheduled' chưa tới T-15: không có nút, chỉ 'Phòng mở lúc HH:mm' (giờ VN)", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z")); // 15:00 giờ VN
    timetable = { data: { entries: [], cancelled: [] } };
    live = {
      data: {
        sessions: [{ id: "l3", title: "Buổi chiều", status: "scheduled", class_id: "c1", scheduled_at: "2026-12-02T09:40:00Z", scheduled_end_at: "2026-12-02T10:00:00Z", created_at: "" }],
      },
    };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText("Phòng mở lúc 16:25")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
  });

  it("buổi live đã kết thúc: không có lối vào phòng", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    live = {
      data: {
        sessions: [{ id: "l4", title: "Đã xong", status: "ended", class_id: "c1", scheduled_at: "2026-12-02T07:30:00Z", scheduled_end_at: "2026-12-02T07:50:00Z", created_at: "" }],
      },
    };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
    expect(screen.queryByText(/Phòng mở lúc|Chờ giáo viên/)).toBeNull();
  });

  it("bài có end_time hỏng: bỏ qua dòng đó, không sập", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    assignments = { data: [assignment({ id: "bad", title: "Hạn hỏng", end_time: "not-a-date" }), assignment()] };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.queryByText(/Hạn hỏng/)).toBeNull();
    expect(screen.getByText("Bài tập: Bài 1")).toBeTruthy();
  });

  it("không có gì hôm nay: trang chủ hiện thẻ trống, trang Lịch học ẩn khối", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    const { container, unmount } = render(<StudentTodayWidget />);
    expect(container.textContent).toBe("");
    unmount();
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText("Hôm nay bạn không có buổi học hay bài đến hạn.")).toBeTruthy();
  });

  describe("Vào phòng (phòng live gắn với buổi lớp)", () => {
    const withRoom = (over: Record<string, unknown> = {}) => session({ livestream_session_id: "room-1", livestream_status: "scheduled", ...over });

    it("từ T-15 tới hết giờ kết thúc + 15 phút: có link tới /rooms/:id; ngoài khung giờ thì không", () => {
      timetable = { data: { entries: [withRoom()], cancelled: [] } };
      const at = (iso: string) => {
        vi.setSystemTime(new Date(iso));
        return render(<StudentTodayWidget showEmpty />);
      };
      let view = at("2026-12-02T11:44:00Z"); // 18:44 VN
      expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
      view.unmount();
      view = at("2026-12-02T11:45:00Z"); // 18:45 VN = T-15
      expect(screen.getByRole("link", { name: "Vào phòng" }).getAttribute("href")).toBe("/rooms/room-1");
      view.unmount();
      view = at("2026-12-02T14:15:00Z"); // 21:15 VN = kết thúc + 15
      expect(screen.getByRole("link", { name: "Vào phòng" })).toBeTruthy();
      view.unmount();
      at("2026-12-02T14:16:00Z"); // 21:16 VN
      expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
    });

    it("buổi chưa có phòng (backend chưa trả trường mới) hoặc phòng đã kết thúc: không có nút", () => {
      vi.setSystemTime(new Date("2026-12-02T12:30:00Z")); // 19:30 VN
      timetable = { data: { entries: [session()], cancelled: [] } };
      const first = render(<StudentTodayWidget showEmpty />);
      expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
      first.unmount();
      timetable = { data: { entries: [withRoom({ livestream_status: "ended" })], cancelled: [] } };
      render(<StudentTodayWidget showEmpty />);
      expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
    });

    it("buổi live của chính phòng đó không thêm dòng 'Live:' thứ hai", () => {
      vi.setSystemTime(new Date("2026-12-02T12:30:00Z"));
      timetable = { data: { entries: [withRoom({ livestream_status: "live" })], cancelled: [] } };
      live = {
        data: {
          sessions: [{ id: "room-1", title: "Buổi 36", status: "live", class_id: "c1", scheduled_at: "2026-12-02T12:00:00Z", scheduled_end_at: "2026-12-02T14:00:00Z", created_at: "" }],
        },
      };
      render(<StudentTodayWidget showEmpty />);
      expect(screen.queryByText(/^Live:/)).toBeNull();
      expect(screen.getAllByRole("link", { name: /Vào phòng/ })).toHaveLength(1);
    });
  });
});
