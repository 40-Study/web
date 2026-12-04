/** /schedule (học viên): việc riêng lưu ở backend vẽ cùng lịch học, màu riêng; bấm mở hộp sửa/xoá, 'Ghi chú' mở hộp thêm mới. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import type { PersonalEvent } from "@/services/personal-event.service";

const state = vi.hoisted(() => ({ grid: {} as { events?: ScheduleEvent[]; onEventClick?: (e: ScheduleEvent) => void; headerActions?: React.ReactNode } }));

const mine: PersonalEvent = {
  id: "pe1", user_id: "u1", title: "Nhắc tôi nộp báo cáo", start_time: "2026-12-05T20:00:00+07:00", end_time: "2026-12-05T21:00:00+07:00",
  is_all_day: false, created_at: "", updated_at: "",
};

vi.mock("@/hooks/queries/use-class-schedule", () => ({
  useMyTimetableEntries: () => ({ data: { entries: [], cancelled: [] }, isLoading: false, isError: false }),
}));
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useLiveSessions: () => ({ data: { sessions: [] }, isError: false }) }));
vi.mock("@/hooks/queries/use-personal-schedule-events", async () => {
  const { personalEventToScheduleEvents, personalEventIdOf } = await import("@/lib/personal-event-schedule");
  return {
    usePersonalScheduleEvents: () => ({
      events: personalEventToScheduleEvents(mine),
      find: (e: { id: string }) => (personalEventIdOf(e.id) === mine.id ? mine : undefined),
      data: [mine],
      isError: false,
      refetch: vi.fn(),
    }),
  };
});
vi.mock("@/components/schedule/week-calendar-grid", () => ({
  default: (props: { events: ScheduleEvent[]; onEventClick: (e: ScheduleEvent) => void; headerActions: React.ReactNode }) => {
    state.grid = props;
    return <div data-testid="grid">{props.headerActions}</div>;
  },
}));
vi.mock("@/components/schedule/personal-event-dialog", () => ({
  PersonalEventDialog: ({ open, event }: { open: boolean; event?: PersonalEvent | null }) =>
    open ? <div role="dialog">{event ? `sửa: ${event.title}` : "thêm mới"}</div> : null,
}));
vi.mock("@/components/schedule/schedule-event-detail-dialog", () => ({ default: () => null }));
vi.mock("@/components/dashboard/student-today-widget", () => ({ StudentTodayWidget: () => null }));

import SchedulePage from "./page";

describe("/schedule — việc riêng từ backend", () => {
  it("vẽ việc riêng, bấm mở hộp sửa với đúng bản ghi", () => {
    render(<SchedulePage />);
    const personal = state.grid.events?.find((e) => e.id === "pe1");
    expect(personal?.kind).toBe("personal-note");
    act(() => state.grid.onEventClick?.(personal as ScheduleEvent));
    expect(screen.getByRole("dialog").textContent).toBe("sửa: Nhắc tôi nộp báo cáo");
  });

  it("nút Ghi chú mở hộp thêm mới", () => {
    render(<SchedulePage />);
    fireEvent.click(screen.getByRole("button", { name: /Ghi chú/ }));
    expect(screen.getByRole("dialog").textContent).toBe("thêm mới");
  });
});
