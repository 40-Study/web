/**
 * G8: lớp của con (GET /parent/children/:id/classes, /classes/:classId — dto.ParentChildClass*Dto, backend #163).
 * Phụ huynh bị tắt quyền: backend trả grades rỗng, attendance 0, attendance_status null; web phải nói "chưa được cấp quyền".
 */
import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { ChildClassesTab } from "./child-classes-tab";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import type { ChildClassDetail } from "@/services/parent-dashboard.service";

const list = {
  items: [
    { id: "k1", name: "Lập trình Go K12", course_id: null, teacher_name: "Cô Lan", instructor_id: "t1", schedule_summary: "T2, T4 · 19:00–20:30", status: "active" },
  ],
  total: 1,
  page: 1,
  page_size: 20,
};

const detail = (granted: boolean): ChildClassDetail => ({
  id: "k1",
  name: "Lập trình Go K12",
  course_id: null,
  status: "active",
  teacher: { instructor_id: "t1", name: "Cô Lan", avatar_url: null },
  sessions: [
    // 19:00 giờ VN = 12:00 UTC.
    { id: "s1", title: "Buổi 1", start_time: "2026-11-23T12:00:00Z", end_time: "2026-11-23T13:30:00Z", status: "completed", attendance_status: granted ? "late" : null },
  ],
  grades: granted ? [{ assignment_id: null, title: "Giữa kỳ", score: 8.5, max_score: 10, graded_at: "2026-11-24T03:00:00Z" }] : [],
  attendance: granted ? { total_sessions: 1, present: 0, absent: 0, late: 1, excused: 0 } : { total_sessions: 0, present: 0, absent: 0, late: 0, excused: 0 },
});

function mockBackend(granted: boolean) {
  mockApi.get.mockImplementation((url: string) =>
    Promise.resolve(envelope(url.endsWith("/classes") ? list : detail(granted))),
  );
}

beforeEach(() => resetMockApi());

describe("ChildClassesTab", () => {
  it("danh sách lớp → bấm mở chi tiết với lịch giờ VN, điểm danh và điểm", async () => {
    mockBackend(true);
    renderWithProviders(<ChildClassesTab childId="c1" canViewGrades canViewAttendance />);
    fireEvent.click(await screen.findByRole("button", { name: /Lập trình Go K12/ }));

    expect(await screen.findByRole("heading", { name: "Lập trình Go K12" })).toBeTruthy();
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/classes/k1");
    const sessions = within(screen.getByTestId("class-sessions"));
    expect(sessions.getByText(/23\/11\/2026 · 19:00–20:30/)).toBeTruthy();
    expect(sessions.getByText("Trễ")).toBeTruthy();
    expect(within(screen.getByTestId("class-grades")).getByText("8,5/10")).toBeTruthy();
    expect(screen.getByText(/Đi muộn 1/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Danh sách lớp" }));
    expect(await screen.findByTestId("child-class-list")).toBeTruthy();
  });

  it("bị tắt quyền điểm/điểm danh thì nói rõ, không hiện 'Chưa có điểm' hay 'Chưa điểm danh'", async () => {
    mockBackend(false);
    renderWithProviders(<ChildClassesTab childId="c1" canViewGrades={false} canViewAttendance={false} />);
    fireEvent.click(await screen.findByRole("button", { name: /Lập trình Go K12/ }));
    expect(await screen.findByText("Bạn chưa được cấp quyền xem điểm của con.")).toBeTruthy();
    expect(screen.getByText("Bạn chưa được cấp quyền xem điểm danh của con.")).toBeTruthy();
    expect(screen.queryByText("Chưa điểm danh")).toBeNull();
    expect(screen.queryByText(/Chưa có điểm/)).toBeNull();
  });
});
