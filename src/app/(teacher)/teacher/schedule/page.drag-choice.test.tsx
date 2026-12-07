/**
 * /teacher/schedule: kéo chọn một khoảng trên lịch hỏi tạo "Buổi học cho lớp" hay "Lịch riêng" (trước đây luôn mở form
 * buổi học, giảng viên không có đường tạo việc riêng từ lịch). Mỗi lựa chọn mở đúng hộp thoại với giờ đã kéo.
 */
import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

const state = vi.hoisted(() => ({ grid: {} as { onSelectMore?: (start: Date, end: Date) => void } }));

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
vi.mock("@/hooks/queries/use-personal-schedule-events", () => ({
  usePersonalScheduleEvents: () => ({ events: [], find: () => undefined, data: [], isError: false, refetch: vi.fn() }),
}));
vi.mock("@/components/schedule/week-calendar-grid", () => ({
  default: (props: { onSelectMore: (start: Date, end: Date) => void }) => {
    state.grid = props;
    return <div data-testid="grid" />;
  },
}));
vi.mock("@/components/schedule/personal-event-dialog", () => ({
  PersonalEventDialog: ({ open, defaultHour, defaultEndTime }: { open: boolean; defaultHour?: number; defaultEndTime?: string }) =>
    open ? <div data-testid="personal-dialog">{`việc riêng ${defaultHour}h-${defaultEndTime ?? "?"}`}</div> : null,
}));
vi.mock("@/components/schedule/schedule-event-form-dialog", () => ({
  default: ({ open, defaultHour, defaultEndTime }: { open: boolean; defaultHour?: number; defaultEndTime?: string }) =>
    open ? <div data-testid="session-dialog">{`buổi học ${defaultHour}h-${defaultEndTime}`}</div> : null,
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
});

async function drag(start: Date, end: Date) {
  renderWithProviders(<TeacherSchedulePage />);
  await screen.findByTestId("grid");
  act(() => state.grid.onSelectMore?.(start, end));
}

describe("/teacher/schedule — kéo chọn khoảng giờ", () => {
  it("hỏi chọn loại trước, chưa mở form nào", async () => {
    await drag(new Date(2026, 11, 8, 14, 0), new Date(2026, 11, 8, 15, 30));
    expect(await screen.findByText("Tạo gì trong khoảng này?")).toBeTruthy();
    expect(screen.getByText("08/12/2026, 14:00 – 15:30")).toBeTruthy();
    expect(screen.queryByTestId("session-dialog")).toBeNull();
    expect(screen.queryByTestId("personal-dialog")).toBeNull();
  });

  it("chọn 'Buổi học cho lớp' mở form buổi học với giờ đã kéo", async () => {
    await drag(new Date(2026, 11, 8, 14, 0), new Date(2026, 11, 8, 15, 30));
    fireEvent.click(await screen.findByRole("button", { name: /Buổi học cho lớp/ }));
    expect((await screen.findByTestId("session-dialog")).textContent).toBe("buổi học 14h-15:30");
    expect(screen.queryByTestId("personal-dialog")).toBeNull();
  });

  it("chọn 'Lịch riêng' mở form việc riêng với giờ đã kéo", async () => {
    await drag(new Date(2026, 11, 8, 14, 0), new Date(2026, 11, 8, 15, 30));
    fireEvent.click(await screen.findByRole("button", { name: /Lịch riêng/ }));
    expect((await screen.findByTestId("personal-dialog")).textContent).toBe("việc riêng 14h-15:30");
    expect(screen.queryByTestId("session-dialog")).toBeNull();
  });

  it("kéo tới nửa đêm hôm sau: việc riêng kết thúc 23:59 (không có 24:00)", async () => {
    await drag(new Date(2026, 11, 8, 22, 0), new Date(2026, 11, 9, 0, 0));
    fireEvent.click(await screen.findByRole("button", { name: /Lịch riêng/ }));
    expect((await screen.findByTestId("personal-dialog")).textContent).toBe("việc riêng 22h-23:59");
  });
});
