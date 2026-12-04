/** Phụ huynh không có trang lịch riêng: việc riêng của chính họ hiện cạnh lịch học của con và mở hộp sửa/xoá khi bấm. */
import { act, render, screen } from "@testing-library/react";
import { clickTab } from "@/test/utils";
import { describe, expect, it, vi } from "vitest";
import type { ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import type { PersonalEvent } from "@/services/personal-event.service";

const state = vi.hoisted(() => ({ grid: {} as { events?: ScheduleEvent[]; onEventClick?: (e: ScheduleEvent) => void } }));

const mine: PersonalEvent = {
  id: "pe1", user_id: "p1", title: "Nhắc tôi họp phụ huynh", start_time: "2026-12-05T20:00:00+07:00", end_time: "2026-12-05T21:00:00+07:00",
  is_all_day: false, created_at: "", updated_at: "",
};

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "child-1" }),
  useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: { src: string; alt: string }) => <img src={props.src} alt={props.alt} />,
}));
vi.mock("@/components/parent/child-overview-tab", () => ({ ChildOverviewTab: () => null }));
vi.mock("@/components/parent/child-attendance-tab", () => ({ ChildAttendanceTab: () => null }));
vi.mock("@/hooks/queries/use-conversations", () => ({ useCreateDirectConversation: () => ({ mutate: vi.fn(), isPending: false }) }));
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
  default: (props: { events: ScheduleEvent[]; onEventClick: (e: ScheduleEvent) => void }) => {
    state.grid = props;
    return <div data-testid="grid" />;
  },
}));
vi.mock("@/components/schedule/personal-event-dialog", () => ({
  PersonalEventDialog: ({ event }: { event: PersonalEvent | null }) => (event ? <div role="dialog">{event.title}</div> : null),
}));
vi.mock("@/hooks/queries/use-parent-dashboard", () => {
  const ok = (data: unknown) => ({ data, isLoading: false, isError: false, refetch: vi.fn() });
  return {
    useChildOverview: () => ({
      ...ok({ id: "child-1", username: "be_an", full_name: "Bé An", relationship: "parent", total_xp: 0, current_streak: 0, enrolled_courses: 0, completed_courses: 0, total_study_minutes: 0, can_view_progress: true, can_view_grades: true, can_view_attendance: true }),
      error: null,
    }),
    useChildCourses: () => ok({ courses: [] }),
    useChildGrades: () => ok({ grades: [] }),
    useChildTimetable: () => ok({ entries: [] }),
    useChildAttendance: () => ({ data: undefined, isLoading: false }),
    useChildAssignments: () => ok({ assignments: [], stats: undefined }),
  };
});

import ChildDetailPage from "./page";

describe("lịch học của con — việc riêng của phụ huynh", () => {
  it("vẽ việc riêng cạnh lịch của con, kiểu việc riêng; bấm mở hộp việc riêng chứ không mở chi tiết buổi học", async () => {
    render(<ChildDetailPage />);
    clickTab(screen.getByRole("tab", { name: /Lịch học/ }));
    const personal = state.grid.events?.find((e) => e.id === "pe1");
    expect(personal?.kind).toBe("personal-note");
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => state.grid.onEventClick?.(personal as ScheduleEvent));
    expect((await screen.findByRole("dialog")).textContent).toBe("Nhắc tôi họp phụ huynh");
  });
});
