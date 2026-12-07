/**
 * Q10 #148 M3/L1/L3: trang chủ có 5 query (thêm bài tập, chung khoá cache với hai widget Hôm nay / Bài tập cần làm).
 * Widget thật được render (không mock): chúng dùng chung query với trang nên không được tự báo thêm. Khi backend sập mà còn cache: MỘT thông báo cấp trang (không mỗi widget một thanh
 * + một live region). Query lỗi lần đầu vẫn hiện hộp lỗi RIÊNG trong widget của nó, retry đúng query lỗi và có trạng thái bận.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Q = { data: unknown; isLoading: boolean; isError: boolean; refetch: ReturnType<typeof vi.fn> };
const q = (data: unknown, isError = false): Q => ({ data, isLoading: false, isError, refetch: vi.fn(async () => undefined) });
let enrolled: Q;
let schedule: Q;
let featured: Q;
let profile: Q;
let assignments: Q;
let live: Q;
let learningStreak: Q;

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (select: (s: { user: { id: string; name: string } }) => unknown) => select({ user: { id: "u1", name: "An" } }),
}));
vi.mock("@/hooks/use-courses", () => ({
  useEnrolledCourses: () => enrolled,
  useFeaturedCourses: () => featured,
}));
vi.mock("@/hooks/queries/use-class-schedule", () => ({ useMyTimetableEntries: () => schedule }));
vi.mock("@/hooks/queries/use-my-assignment-list", () => ({ useMyAssignmentList: () => assignments }));
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useLiveSessions: () => live }));
vi.mock("@/hooks/queries/use-sessions", () => ({
  useMyAttendances: () => q({ attendances: [] }),
  useCheckIn: () => ({ mutate: vi.fn(), isPending: false }),
  useCheckOut: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/queries/use-user-stats", () => ({ usePublicProfile: () => profile }));
vi.mock("@/hooks/queries/use-student-insights", () => ({ useMyLearningStreak: () => learningStreak }));

import { HomeDashboard } from "./home-dashboard";

const EMPTY_TIMETABLE = { entries: [], cancelled: [] };
const OPEN_ASSIGNMENT = {
  id: "a1",
  title: "Bài đang mở",
  is_published: true,
  start_time: "2020-01-01T00:00:00Z",
  end_time: "2099-01-01T00:00:00Z",
  allow_late_submission: false,
  max_late_days: 0,
  grace_period_minutes: 0,
  my_submission: null,
};
const PROFILE = { stats: { total_points: 100, level: 2, level_progress: 30, current_streak: 3, longest_streak: 5 }, activity: [] };

beforeEach(() => {
  localStorage.clear();
  enrolled = q([]);
  schedule = q(EMPTY_TIMETABLE);
  featured = q([]);
  profile = q(PROFILE);
  assignments = q([]);
  live = q({ sessions: [] });
  learningStreak = q(undefined);
});

describe("HomeDashboard — Q10 #148", () => {
  it("không lỗi: không có thông báo dữ liệu cũ", () => {
    render(<HomeDashboard />);
    expect(screen.queryByText(/Không làm mới được/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("M3: cả năm query lỗi mà còn cache: MỘT thông báo + MỘT nút 'Thử lại', không hộp lỗi trong widget", () => {
    assignments = q([OPEN_ASSIGNMENT], true);
    enrolled = q([], true);
    schedule = q(EMPTY_TIMETABLE, true);
    featured = q([], true);
    profile = q(PROFILE, true);
    render(<HomeDashboard />);
    expect(screen.getAllByText(/Không làm mới được/)).toHaveLength(1);
    expect(screen.getAllByRole("status").filter((el) => /Không làm mới được/.test(el.textContent ?? ""))).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Thử lại" })).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    for (const query of [enrolled, schedule, featured, profile, assignments]) expect(query.refetch).toHaveBeenCalledTimes(1);
  });

  it("thời khoá biểu (chung với khối Hôm nay) lỗi mà còn cache: đúng MỘT 'Thử lại' với widget thật", () => {
    schedule = q({ entries: [], cancelled: [] }, true);
    render(<HomeDashboard />);
    expect(screen.getByText("Hôm nay bạn không có buổi học hay bài đến hạn.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Thử lại" })).toHaveLength(1);
  });

  it("bài tập (chung với hai widget) lỗi mà còn cache: đúng MỘT 'Thử lại', danh sách vẫn hiện", () => {
    assignments = q([OPEN_ASSIGNMENT], true);
    render(<HomeDashboard />);
    expect(screen.getByText("Bài đang mở")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Thử lại" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(assignments.refetch).toHaveBeenCalledTimes(1);
  });

  it("buổi live (chỉ khối Hôm nay tải) lỗi mà còn cache: khối tự báo, đúng MỘT 'Thử lại'", () => {
    live = q({ sessions: [] }, true);
    render(<HomeDashboard />);
    expect(screen.getAllByRole("button", { name: "Thử lại" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(live.refetch).toHaveBeenCalledTimes(1);
  });

  it("chỉ một query lỗi mà còn cache: thông báo, retry chỉ query đó", () => {
    schedule = q(EMPTY_TIMETABLE, true);
    render(<HomeDashboard />);
    expect(screen.getAllByText(/Không làm mới được/)).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(schedule.refetch).toHaveBeenCalledTimes(1);
    expect(enrolled.refetch).not.toHaveBeenCalled();
    expect(profile.refetch).not.toHaveBeenCalled();
  });

  it("L1: 'khoá nổi bật' lỗi LẦN ĐẦU còn 'khoá của tôi' có cache: hộp lỗi riêng, không ghi 'dữ liệu cũ'; retry làm mới mọi query đang lỗi", () => {
    featured = q(undefined, true);
    enrolled = q([], true);
    render(<HomeDashboard />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Chưa tải được dữ liệu");
    // khoá của tôi lỗi nhưng còn cache nên thuộc thông báo cấp trang, không lẫn vào widget gợi ý
    expect(screen.getAllByText(/Không làm mới được/)).toHaveLength(1);
    fireEvent.click(within(alert).getByRole("button", { name: "Thử lại" }));
    expect(featured.refetch).toHaveBeenCalledTimes(1);
    expect(enrolled.refetch).toHaveBeenCalledTimes(1);
  });

  it("L3: nút 'Thử lại' trong hộp lỗi widget hiện trạng thái bận khi refetch còn chạy", async () => {
    profile = { ...q(undefined, true), refetch: vi.fn(() => new Promise(() => {})) };
    render(<HomeDashboard />);
    const retry = screen.getAllByRole("alert")[0].querySelector("button") as HTMLButtonElement;
    fireEvent.click(retry);
    expect(await screen.findAllByRole("button", { name: "Đang tải lại…" })).not.toHaveLength(0);
  });
});

describe("HomeDashboard — chuỗi ngày học cùng nguồn với header", () => {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  const last7Days = Array.from({ length: 7 }, (_, i) => ({
    date: new Date(new Date(`${today}T00:00:00Z`).getTime() - (6 - i) * 86_400_000).toISOString().slice(0, 10),
    active: i >= 5,
  }));

  it("số chuỗi lấy từ /student/learning-streak, không từ chỉ số hồ sơ; hôm nay đã học thì ô hôm nay sáng", () => {
    learningStreak = q({ current_streak: 2, longest_streak: 12, active_today: true, last_7_days: last7Days });
    render(<HomeDashboard />);
    expect(screen.getByText("2 ngày liên tiếp")).toBeTruthy();
    expect(screen.queryByText("3 ngày liên tiếp")).toBeNull();
    expect(screen.getByText("Kỷ lục 12 ngày")).toBeTruthy();
    expect(screen.queryByText("Hoàn thành một bài học để giữ chuỗi")).toBeNull();
    expect(screen.getAllByLabelText(/Hôm nay: đã học/).length).toBeGreaterThan(0);
  });

  it("API chuỗi chưa có dữ liệu: dự phòng bằng số của hồ sơ (cùng nguồn ở backend)", () => {
    render(<HomeDashboard />);
    expect(screen.getAllByText("3 ngày liên tiếp").length).toBeGreaterThan(0);
  });
});

describe("HomeDashboard — khối Hôm nay", () => {
  it("bài quá hạn không che buổi học tối nay; '+ N mục nữa' là link tới Lịch học", () => {
    const lateAt = new Date(Date.now() - 3_600_000).toISOString();
    const overdue = Array.from({ length: 6 }, (_, i) => ({
      ...OPEN_ASSIGNMENT,
      id: `late${i}`,
      title: `Bài trễ ${i}`,
      end_time: lateAt,
      allow_late_submission: true,
      max_late_days: 3,
    }));
    assignments = q(overdue);
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
    schedule = q({
      entries: [
        { session_id: "s1", class_id: "c1", class_name: "Lớp Tối nay", day_of_week: 0, date: today, start_time: "23:30", end_time: "23:59", status: "scheduled" },
      ],
      cancelled: [],
    });
    render(<HomeDashboard />);
    const todayBlock = screen.getByRole("region", { name: /^Hôm nay/ });
    expect(within(todayBlock).getByText("Lớp Tối nay")).toBeTruthy();
    const more = within(todayBlock).getByRole("link", { name: /\+ \d+ mục nữa/ });
    expect(more.getAttribute("href")).toBe("/schedule");
  });
});
