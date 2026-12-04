/**
 * /teacher/schedule: việc riêng (`/me/events`) vẽ trên lịch cạnh buổi dạy và mở hộp sửa/xoá khi bấm, nhưng KHÔNG tính vào
 * giờ dạy / số buổi ở thẻ số phía trên.
 */
import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import type { PersonalEvent } from "@/services/personal-event.service";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

const state = vi.hoisted(() => ({ grid: {} as { events?: ScheduleEvent[]; onEventClick?: (e: ScheduleEvent) => void } }));
const mine: PersonalEvent = {
  id: "pe1", user_id: "t-1", title: "Nhắc tôi chấm bài", start_time: "2026-12-05T20:00:00+07:00", end_time: "2026-12-05T21:00:00+07:00",
  is_all_day: false, created_at: "", updated_at: "",
};

vi.mock("@/hooks/queries/use-class-schedule", async (orig) => ({
  ...(await orig<typeof import("@/hooks/queries/use-class-schedule")>()),
  useMyTimetableEntries: () => ({ data: { entries: [], cancelled: [] }, isPending: false, isError: false, refetch: vi.fn() }),
}));
vi.mock("@/hooks/queries/use-live-sessions", async (orig) => ({
  ...(await orig<typeof import("@/hooks/queries/use-live-sessions")>()),
  useLiveSessions: () => ({ data: { sessions: [] }, isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock("@/hooks/queries/use-absence-requests", async (orig) => ({
  ...(await orig<typeof import("@/hooks/queries/use-absence-requests")>()),
  useTeacherAbsenceRequests: () => ({ data: { items: [], total: 0, page: 1, page_size: 1 } }),
}));
const personalState = vi.hoisted(() => ({ failed: false, staleError: false, refetch: vi.fn() }));
vi.mock("@/hooks/queries/use-personal-schedule-events", async () => {
  const { personalEventToScheduleEvents, personalEventIdOf } = await import("@/lib/personal-event-schedule");
  return {
    usePersonalScheduleEvents: () => ({
      events: personalEventToScheduleEvents(mine),
      find: (e: { id: string }) => (personalEventIdOf(e.id) === mine.id ? mine : undefined),
      data: personalState.failed ? undefined : [mine],
      isError: personalState.failed || personalState.staleError,
      refetch: personalState.refetch,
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
  PersonalEventDialog: ({ open, event, defaultHour }: { open: boolean; event?: PersonalEvent | null; defaultHour?: number }) =>
    open ? <div role="dialog">{event ? `sửa: ${event.title}` : `thêm mới lúc ${defaultHour}h`}</div> : null,
}));

import TeacherSchedulePage from "./page";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import { useAuthStore } from "@/stores/auth.store";

beforeEach(() => {
  resetMockApi();
  mockApi.get.mockResolvedValue(envelope({}));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  useAuthStore.setState({ user: { id: "t-1", name: "Nguyễn Văn A" } as never });
  personalState.failed = false;
  personalState.staleError = false;
  personalState.refetch.mockReset();
});

describe("/teacher/schedule — việc riêng", () => {
  it("vẽ việc riêng trên lịch, bấm mở hộp sửa; không tính vào số buổi dạy", async () => {
    renderWithProviders(<TeacherSchedulePage />);
    await screen.findByTestId("grid");
    const personal = state.grid.events?.find((e) => e.id === "pe1");
    expect(personal?.kind).toBe("personal-note");
    expect(screen.getAllByTestId("schedule-stat").map((el) => el.textContent).join(" ")).toContain("0 buổi");
    act(() => state.grid.onEventClick?.(personal as ScheduleEvent));
    expect((await screen.findByRole("dialog")).textContent).toBe("sửa: Nhắc tôi chấm bài");
  });

  it("việc riêng tải lỗi lần đầu: báo ở dòng lỗi lịch, 'Thử lại' tải lại đúng nguồn đó", async () => {
    personalState.failed = true;
    renderWithProviders(<TeacherSchedulePage />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Chưa tải được đầy đủ lịch");
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(personalState.refetch).toHaveBeenCalledTimes(1);
  });

  it("nút 'Thêm việc riêng' mở hộp thêm mới (không phải form buổi học) với giờ tròn kế tiếp", () => {
    renderWithProviders(<TeacherSchedulePage />);
    fireEvent.click(screen.getByRole("button", { name: /Thêm việc riêng/ }));
    expect(screen.getByRole("dialog").textContent).toMatch(/^thêm mới lúc \d+h$/);
  });

  it("sau 22:00 giờ Việt Nam: nút 'Thêm việc riêng' mở lúc 8h sáng mai thay vì 23h (không bắt đầu = kết thúc)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      // 23:10 giờ VN = 16:10 UTC, bất kể múi giờ của máy chạy test.
      vi.setSystemTime(new Date("2026-12-04T16:10:00Z"));
      renderWithProviders(<TeacherSchedulePage />);
      fireEvent.click(screen.getByRole("button", { name: /Thêm việc riêng/ }));
      expect(screen.getByRole("dialog").textContent).toBe("thêm mới lúc 8h");
    } finally {
      vi.useRealTimers();
    }
  });

  it("làm mới việc riêng lỗi mà còn cache: giữ lịch + một thông báo dữ liệu cũ, không hộp lỗi", async () => {
    personalState.staleError = true;
    renderWithProviders(<TeacherSchedulePage />);
    await screen.findByTestId("grid");
    expect(screen.queryByText(/Chưa tải được đầy đủ lịch/)).toBeNull();
    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("việc riêng");
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(personalState.refetch).toHaveBeenCalledTimes(1);
    expect(state.grid.events?.some((e) => e.id === "pe1")).toBe(true);
  });
});
