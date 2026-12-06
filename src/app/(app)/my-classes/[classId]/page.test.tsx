/**
 * Trang một lớp (học viên): tab theo `?tab=`, bấm tab ghi vào URL, mỗi tab chỉ hiện dữ liệu của lớp này, id lớp không
 * thuộc học viên thì "Không tìm thấy". Đồng hồ ghim.
 */
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders, clickTab } from "@/test/utils";

const replace = vi.fn();
const nav = vi.hoisted(() => ({ search: "", classId: "K2", now: "2026-12-02T08:00:00Z" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => `/my-classes/${nav.classId}`,
  useSearchParams: () => new URLSearchParams(nav.search),
  useParams: () => ({ classId: nav.classId }),
}));
vi.mock("@/hooks/use-courses", () => ({
  useEnrolledCourses: () => ({
    data: [{ id: "c1", title: "ReactJS nâng cao", slug: "reactjs", deliveryMode: "cohort", instructor: { id: "t", name: "Cô Lan" } }],
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@/services/my-class.service", () => ({
  myClassService: { list: async () => [{ class_id: "K2", class_name: "Lớp ReactJS K12", status: "active", is_ended: false, course_id: "c1", course_title: "ReactJS nâng cao" }] },
}));
const ok = (data: unknown) => ({ data, isLoading: false, isError: false, refetch: vi.fn() });
vi.mock("@/hooks/queries/use-class-schedule", () => ({
  useMyTimetableEntries: () =>
    ok({
      entries: [
        { class_id: "K2", class_name: "Lớp ReactJS K12", session_id: "s1", date: "2026-12-02", day_of_week: 3, start_time: "19:00", end_time: "21:00", status: "scheduled", room: "P.201", topic: "Hooks nâng cao", livestream_session_id: "r1", livestream_status: "scheduled" },
        { class_id: "K9", class_name: "Lớp khác", session_id: "s9", date: "2026-12-02", day_of_week: 3, start_time: "17:00", end_time: "18:00", status: "scheduled" },
      ],
      cancelled: [],
    }),
}));
const A = (id: string, title: string, over: Record<string, unknown> = {}) => ({
  id, title, class_id: "K2", is_published: true, start_time: "2026-11-25T00:00:00Z", end_time: "2026-12-05T10:00:00Z", my_submission: null, ...over,
});
vi.mock("@/hooks/queries/use-my-assignment-list", () => ({
  useMyAssignmentList: () =>
    ok([A("a1", "Bài hooks"), A("a2", "Bài đã nộp", { my_submission: { id: "s", status: "graded", score: 9, max_score: 10 } }), A("a3", "Bài lớp khác", { class_id: "K9" })]),
}));
const liveParams = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock("@/hooks/queries/use-live-sessions", () => ({
  useLiveSessions: (params: unknown) => {
    liveParams.calls.push(params);
    return ok({ sessions: [{ id: "l1", title: "Ôn tập live", status: "live", class_id: "K2", created_at: "" }] });
  },
}));
vi.mock("@/hooks/queries/use-sessions", () => ({
  useAllMyAttendances: () =>
    ok([
      { id: "r1", session_id: "s0", class_name: "Lớp ReactJS K12", student_id: "u", status: "present" },
      { id: "r2", session_id: "s00", class_name: "Lớp ReactJS K12", student_id: "u", status: "absent" },
      { id: "r3", session_id: "s9", class_name: "Lớp khác", student_id: "u", status: "present" },
      // Lớp khác trùng tên: có class_id nên không lẫn vào lớp K2.
      { id: "r4", session_id: "s8", class_name: "Lớp ReactJS K12", class_id: "K7", student_id: "u", status: "absent" },
      { id: "r5", session_id: "s7", class_name: "Lớp ReactJS K12", class_id: "K2", student_id: "u", status: "present" },
    ]),
}));
vi.mock("@/components/meet/class-live-recordings", () => ({
  ClassLiveRecordings: ({ classId }: { classId: string }) => <p>Bản ghi của {classId}</p>,
  sessionTimeLabel: () => "Bắt đầu —",
}));

import MyClassDetailPage from "./page";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(nav.now)); // mặc định 15:00 VN
  replace.mockClear();
  nav.search = "";
  nav.classId = "K2";
});
afterEach(() => {
  vi.useRealTimers();
  nav.now = "2026-12-02T08:00:00Z";
});

describe("/my-classes/[classId]", () => {
  it("Tổng quan: tên lớp là h1, khoá + giảng viên + buổi tới, ô số liệu, buổi hôm nay", async () => {
    renderWithProviders(<MyClassDetailPage />);
    expect(await screen.findByRole("heading", { level: 1, name: "Lớp ReactJS K12" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "ReactJS nâng cao" }).getAttribute("href")).toBe("/courses/reactjs");
    expect(screen.getByText("Cô Lan")).toBeTruthy();
    expect(screen.getByText("Hôm nay, 19:00–21:00")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Bài cần làm\s*1/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Chuyên cần\s*67% có mặt/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Buổi live\s*1 đang diễn ra/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Tổng quan" }).getAttribute("aria-selected")).toBe("true");
  });

  it("Tổng quan: thẻ 'Buổi tới' chưa tới giờ vào phòng thì không có nút, hiện giờ mở phòng + đếm ngược + 'Học bài'", async () => {
    renderWithProviders(<MyClassDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Lớp ReactJS K12" });
    expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
    // Thẻ "Buổi tới" và dòng "Hôm nay" đều báo giờ mở phòng (19:00 - 15 phút).
    expect(screen.getAllByText("Phòng mở lúc 18:45").length).toBe(2);
    expect(screen.getByText("Bắt đầu sau 4 giờ")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Học bài" }).getAttribute("href")).toBe("/courses/reactjs/learn");
  });

  it("Tổng quan: trong cửa sổ vào phòng (từ 15 phút trước giờ) thẻ 'Buổi tới' và dòng 'Hôm nay' đều có 'Vào phòng' tới /rooms/:id", async () => {
    nav.now = "2026-12-02T11:50:00Z"; // 18:50 VN
    // beforeEach đã đặt giờ hệ thống theo giá trị mặc định trước khi test đổi `nav.now`, nên phải đặt lại ở đây.
    vi.setSystemTime(new Date(nav.now));
    renderWithProviders(<MyClassDetailPage />);
    // Tiêu đề lớp hiện trước khi thời khoá biểu về, nên phải chờ chính nút "Vào phòng" (cho thời gian dài hơn mặc định 1s vì CI chậm).
    const links = await screen.findAllByRole("link", { name: "Vào phòng" }, { timeout: 5000 });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link.getAttribute("href")).toBe("/rooms/r1");
    expect(screen.queryByText(/Phòng mở lúc/)).toBeNull();
    expect(screen.getByText("Bắt đầu sau 10 phút")).toBeTruthy();
  });

  it("bấm tab hoặc ô số liệu ghi ?tab= vào URL", async () => {
    nav.search = "from=menu";
    renderWithProviders(<MyClassDetailPage />);
    clickTab(await screen.findByRole("tab", { name: "Lịch" }));
    expect(replace).toHaveBeenCalledWith("/my-classes/K2?from=menu&tab=schedule", { scroll: false });
    fireEvent.click(screen.getByRole("button", { name: /Bài cần làm/ }));
    expect(replace).toHaveBeenLastCalledWith("/my-classes/K2?from=menu&tab=assignments", { scroll: false });
  });

  it("?tab=assignments: chỉ bài của lớp, chia Cần làm / Đã nộp kèm điểm", async () => {
    nav.search = "tab=assignments";
    renderWithProviders(<MyClassDetailPage />);
    expect(await screen.findByText("Bài hooks")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Cần làm (1)" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Đã nộp (1)" })).toBeTruthy();
    expect(screen.getByText("Đã chấm 9/10")).toBeTruthy();
    expect(screen.queryByText("Bài lớp khác")).toBeNull();
  });

  it("?tab=schedule: buổi của lớp này theo ngày, tiêu đề không lặp tên lớp; không lẫn lớp khác", async () => {
    nav.search = "tab=schedule";
    renderWithProviders(<MyClassDetailPage />);
    expect(await screen.findByText("19:00–21:00")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Hôm nay 02/12" })).toBeTruthy();
    expect(screen.getByText("Hooks nâng cao")).toBeTruthy();
    expect(screen.queryByText("17:00–18:00")).toBeNull();
  });

  it("?tab=live: 'Vào phòng' cho buổi đang diễn ra + bản ghi của lớp", async () => {
    nav.search = "tab=live";
    renderWithProviders(<MyClassDetailPage />);
    expect((await screen.findByRole("link", { name: "Vào phòng" })).getAttribute("href")).toBe("/rooms/l1");
    expect(screen.getByText("Bản ghi của K2")).toBeTruthy();
    // Backend lọc theo lớp, không tải mọi lớp rồi lọc ở web.
    expect(liveParams.calls.at(-1)).toEqual({ class_id: "K2", page_size: 50 });
  });

  it("tab live gọi 'Buổi live & bản ghi'; ?tab=recordings (đồng nghĩa) mở đúng tab đó", async () => {
    nav.search = "tab=recordings";
    renderWithProviders(<MyClassDetailPage />);
    const tab = await screen.findByRole("tab", { name: "Buổi live & bản ghi" });
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("link", { name: "Xem tất cả buổi live" }).getAttribute("href")).toBe("/livestream");
  });

  it("?tab=attendance: chỉ bản ghi của lớp này", async () => {
    nav.search = "tab=attendance";
    renderWithProviders(<MyClassDetailPage />);
    const list = await screen.findByTestId("my-attendance-cards");
    // r1, r2 (backend cũ, khớp tên) + r5 (đúng class_id); r4 cùng tên nhưng lớp K7 bị loại.
    expect(list.querySelectorAll("li")).toHaveLength(3);
  });

  it("id lớp không thuộc học viên: 'Không tìm thấy', link về danh sách", async () => {
    nav.classId = "K404";
    renderWithProviders(<MyClassDetailPage />);
    expect(await screen.findByText("Không tìm thấy lớp này trong các lớp của bạn.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Về Lớp của tôi" }).getAttribute("href")).toBe("/my-classes");
  });
});
