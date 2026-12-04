/** ORG-1.7: /org/schedule: lịch tổng của tổ chức, bộ lọc đi theo query, cảnh báo xung đột. */
import { fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrgSchedule } from "@/services/org-facility.service";

const state = vi.hoisted(() => ({
  schedule: undefined as OrgSchedule | undefined,
  scheduleCalls: [] as unknown[],
  todayCalls: [] as unknown[],
}));

vi.mock("@/hooks/queries/use-org-area", () => ({ useActiveOrgId: () => "org-1" }));
vi.mock("@/hooks/queries/use-org-branches", () => ({
  useOrgBranches: () => ({
    data: [{ id: "b1", organization_id: "org-1", name: "Cơ sở 1", is_active: true, rooms: [{ id: "r1", organization_id: "org-1", branch_id: "b1", name: "P101", is_active: true }] }],
  }),
}));
vi.mock("@/hooks/queries/use-org-schedule", () => ({
  useOrgSchedule: (_org: string, params: unknown) => {
    state.scheduleCalls.push(params);
    return { data: state.schedule, isPending: false, isError: false, refetch: vi.fn() };
  },
  useOrgScheduleToday: (_org: string, filters: unknown) => {
    state.todayCalls.push(filters);
    return { now: new Date("2027-03-01T08:00:00"), classToday: [], liveToday: [], isLoading: false, isError: false, refetch: vi.fn() };
  },
  useOrgTeachers: () => ({ data: [{ id: "t1", user_name: "lan", full_name: "Cô Lan" }] }),
}));
// Lưới FullCalendar không chạy được trong jsdom: thay bằng bản giả báo khoảng ngày và liệt kê tiêu đề buổi.
vi.mock("@/components/schedule/week-calendar-grid", () => ({
  default: ({ events, onRangeChange }: { events: { id: string; title: string }[]; onRangeChange?: (s: Date, e: Date) => void }) => {
    useEffect(() => onRangeChange?.(new Date("2027-03-01T00:00:00"), new Date("2027-03-08T00:00:00")), [onRangeChange]);
    return <ul data-testid="grid">{events.map((e) => <li key={e.id}>{e.title}</li>)}</ul>;
  },
}));

import OrgSchedulePage from "./page";

const ENTRY = {
  session_id: "s1", class_id: "c1", class_name: "Toán 10A", day_of_week: 1, date: "2027-03-02", start_time: "09:00", end_time: "10:00",
  status: "scheduled", is_substitute: false, has_conflict: true, teacher_name: "Cô Lan",
};

beforeEach(() => {
  state.scheduleCalls = [];
  state.todayCalls = [];
  state.schedule = {
    from: "2027-03-01", to: "2027-03-07", entries: [ENTRY],
    conflicts: [{ type: "room", date: "2027-03-02", resource_id: "r1", resource_name: "P101 · Cơ sở 1",
      sessions: [{ session_id: "s1", class_id: "c1", class_name: "Toán 10A", start_time: "09:00", end_time: "10:00" }, { session_id: "s2", class_id: "c2", class_name: "Lý 10B", start_time: "09:30", end_time: "10:30" }] }],
  };
});

describe("/org/schedule", () => {
  it("vẽ buổi của lớp trong tổ chức, báo xung đột và gọi API đúng khoảng ngày của lịch", () => {
    render(<OrgSchedulePage />);
    expect(screen.getByTestId("grid").textContent).toContain("Toán 10A");
    expect(screen.getByRole("alert", { name: "Xung đột lịch" }).textContent).toContain("Phòng P101 · Cơ sở 1");
    expect(state.scheduleCalls).toContainEqual({ from: "2027-03-01", to: "2027-03-07" });
  });

  it("đổi bộ lọc giảng viên gửi teacher_id cho cả lịch và khối Hôm nay", async () => {
    render(<OrgSchedulePage />);
    fireEvent.click(screen.getByRole("combobox", { name: "Giảng viên" }));
    fireEvent.click(await screen.findByRole("option", { name: "Cô Lan" }));
    expect(state.scheduleCalls.at(-1)).toEqual({ from: "2027-03-01", to: "2027-03-07", teacher_id: "t1" });
    expect(state.todayCalls.at(-1)).toEqual({ teacher_id: "t1" });
  });

  it("khối Hôm nay nói về tổ chức, không nói 'bạn'", () => {
    render(<OrgSchedulePage />);
    expect(screen.getByText("Hôm nay tổ chức không có buổi học nào.")).toBeTruthy();
  });
});
