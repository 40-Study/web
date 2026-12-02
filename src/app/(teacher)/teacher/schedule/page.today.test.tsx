/**
 * Màn đầu lịch giảng dạy: lời chào (h1), khối "Hôm nay" (buổi lớp có Điểm danh, buổi live có nút phòng), thẻ số +
 * đơn vắng chờ duyệt NẰM TRÊN lịch, tiêu đề lịch "Lịch giảng dạy" (h2).
 */
import { fireEvent, screen, within } from "@testing-library/react";
import { addDays, format } from "date-fns";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

const timetable = vi.hoisted(() => ({ entries: [] as unknown[], state: "ok" as "ok" | "loading" | "error", refetch: vi.fn() }));
const live = vi.hoisted(() => ({ sessions: [] as unknown[] }));
vi.mock("@/hooks/queries/use-class-schedule", async (orig) => ({
  ...(await orig<typeof import("@/hooks/queries/use-class-schedule")>()),
  useMyTimetableEntries: () =>
    timetable.state === "ok"
      ? { data: { entries: timetable.entries, cancelled: [] }, isPending: false, isError: false, refetch: timetable.refetch }
      : { data: undefined, isPending: timetable.state === "loading", isError: timetable.state === "error", refetch: timetable.refetch },
}));
vi.mock("@/hooks/queries/use-live-sessions", async (orig) => ({
  ...(await orig<typeof import("@/hooks/queries/use-live-sessions")>()),
  useLiveSessions: () => ({ data: { sessions: live.sessions }, isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock("@/hooks/queries/use-absence-requests", async (orig) => ({
  ...(await orig<typeof import("@/hooks/queries/use-absence-requests")>()),
  useTeacherAbsenceRequests: () => ({ data: { items: [], total: 3, page: 1, page_size: 1 } }),
}));

import TeacherSchedulePage from "./page";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import { useAuthStore } from "@/stores/auth.store";
import { toVnWallClock } from "@/lib/teacher-schedule-events";

// Cùng hệ giờ với hook (giờ VN dạng "giờ tường"): runner ở múi khác (CI chạy UTC) vẫn ra đúng ngày VN.
const now = toVnWallClock(new Date());
const todayKey = format(now, "yyyy-MM-dd");
const classSession = (date: string, name: string) => ({
  session_id: `ss-${name}`,
  class_id: `c-${name}`,
  class_name: name,
  day_of_week: new Date(`${date}T12:00:00`).getDay(),
  date,
  start_time: "00:00",
  end_time: "23:59",
  status: "scheduled",
  room: "P.301",
});

beforeEach(() => {
  resetMockApi();
  mockApi.get.mockResolvedValue(envelope({}));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  useAuthStore.setState({ user: { id: "t-1", name: "Nguyễn Văn A" } as never });
  timetable.entries = [];
  timetable.state = "ok";
  timetable.refetch.mockReset();
  live.sessions = [];
});
afterEach(() => vi.unstubAllGlobals());

describe("/teacher/schedule — màn đầu", () => {
  it("lời chào là h1; Hôm nay có buổi lớp (Điểm danh) và buổi live đang diễn ra (Vào phòng live); thẻ số trên lịch", async () => {
    timetable.entries = [classSession(todayKey, "ReactJS K12")];
    live.sessions = [
      {
        id: "live-1",
        title: "Ôn tập hooks",
        status: "live",
        host_id: "t-1",
        scheduled_at: new Date().toISOString(),
        scheduled_end_at: new Date(Date.now() + 3600_000).toISOString(),
        created_at: new Date().toISOString(),
      },
    ];
    renderWithProviders(<TeacherSchedulePage />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Chào buổi (sáng|chiều|tối), Nguyễn Văn A$/);
    const todayBlock = await screen.findByRole("region", { name: /^Hôm nay/ });
    expect(within(todayBlock).getByText("ReactJS K12")).toBeTruthy();
    expect(within(todayBlock).getByRole("link", { name: /Điểm danh/ }).getAttribute("href")).toBe(
      "/teacher/classes/c-ReactJS K12/attendance",
    );
    expect(within(todayBlock).getByText("Ôn tập hooks")).toBeTruthy();
    expect(within(todayBlock).getByRole("link", { name: /Vào phòng live/ }).getAttribute("href")).toBe("/rooms/live-1");

    expect(screen.getByText("Đơn xin vắng chờ duyệt").closest("div")?.textContent).toContain("3");
    expect(screen.getByRole("link", { name: "Xem đơn" }).getAttribute("href")).toBe("/teacher/absence-requests");
    // Dưới lg: chip số một hàng với nhãn ngắn (lịch còn trong màn hình đầu); lg: nhãn đầy đủ.
    expect(screen.getByText("Giờ dạy").className).toContain("lg:hidden");
    expect(screen.getByText("Giờ dạy trong khoảng đang xem").className).toContain("lg:inline");
    expect(screen.getByText("Đơn vắng chờ").className).toContain("lg:hidden");
    expect(screen.getAllByTestId("schedule-stat")[0].parentElement?.className).toContain("grid-cols-3");

    const calendarHeading = screen.getByRole("heading", { level: 2, name: "Lịch giảng dạy" });
    const firstStat = screen.getAllByTestId("schedule-stat")[0];
    // Thẻ số đứng TRƯỚC lịch trong thứ tự tài liệu (màn đầu thấy được).
    expect(firstStat.compareDocumentPosition(calendarHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("button", { name: /Thêm buổi học lẻ \/ buổi bù/ })).toBeTruthy();
  });

  it("hôm nay không có buổi: báo không có buổi dạy và nêu buổi tới gần nhất", async () => {
    timetable.entries = [classSession(format(addDays(now, 2), "yyyy-MM-dd"), "Flutter K5")];
    renderWithProviders(<TeacherSchedulePage />);
    expect(await screen.findByText("Hôm nay bạn không có buổi dạy nào.")).toBeTruthy();
    expect(screen.getByText(/^Buổi tới: [^·]+ 00:00 · Flutter K5$/)).toBeTruthy();
    expect(screen.queryByRole("region", { name: /^Hôm nay/ })).toBeNull();
  });

  it("lịch hôm nay đang tải: skeleton, không vội nói 'không có buổi dạy'", () => {
    timetable.state = "loading";
    renderWithProviders(<TeacherSchedulePage />);
    expect(screen.getByLabelText("Đang tải buổi dạy hôm nay")).toBeTruthy();
    expect(screen.queryByText("Hôm nay bạn không có buổi dạy nào.")).toBeNull();
  });

  it("lịch hôm nay tải lỗi: báo không tải được + Thử lại gọi lại, không nói 'không có buổi dạy'", () => {
    timetable.state = "error";
    renderWithProviders(<TeacherSchedulePage />);
    expect(screen.getByText("Không tải được lịch hôm nay.")).toBeTruthy();
    expect(screen.queryByText("Hôm nay bạn không có buổi dạy nào.")).toBeNull();
    const block = screen.getByText("Không tải được lịch hôm nay.").closest("section") as HTMLElement;
    fireEvent.click(within(block).getByRole("button", { name: "Thử lại" }));
    expect(timetable.refetch).toHaveBeenCalled();
  });

  it("hơn 4 buổi hôm nay: '+ N buổi nữa' là link cuộn tới lịch bên dưới", async () => {
    const day = format(now, "yyyy-MM-dd");
    timetable.entries = ["A", "B", "C", "D", "E", "F"].map((n) => classSession(day, `Lớp ${n}`));
    renderWithProviders(<TeacherSchedulePage />);
    const more = await screen.findByRole("link", { name: "+ 2 buổi nữa" });
    expect(more.getAttribute("href")).toBe("#lich-giang-day");
    expect(document.getElementById("lich-giang-day")?.contains(screen.getByRole("heading", { level: 2, name: "Lịch giảng dạy" }))).toBe(true);
  });
});
