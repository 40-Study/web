/**
 * Tooltip hover của sự kiện không được đè lên popover "+N" của FullCalendar: khi popover mở thì tooltip ẩn.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WeekCalendarGrid, { type ScheduleEvent } from "./week-calendar-grid";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
});
afterEach(() => vi.unstubAllGlobals());

// Đồng hồ cố định 12:00 giờ VN (05:00 UTC, cùng ngày ở cả UTC lẫn giờ VN): lịch dựng tuần theo giờ VN nên với đồng hồ thật,
// runner UTC lúc 17:00-24:00 đã sang ngày khác ở VN và buổi "19:00 hôm nay" rơi ra ngoài tuần đang xem.
vi.useFakeTimers({ toFake: ["Date"] });
vi.setSystemTime(new Date("2026-11-11T05:00:00Z"));
afterAll(() => vi.useRealTimers());

const day = new Date();
const at = (h: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).toISOString();
const EVENT: ScheduleEvent = { id: "e1", title: "Lớp tối", startTime: at(19), endTime: at(21), type: "video", status: "upcoming", kind: "class-session" };

describe("WeekCalendarGrid — tooltip và popover '+N'", () => {
  it("đang hover hiện tooltip; popover '+N' mở thì tooltip ẩn và không hiện lại tới khi popover đóng", async () => {
    render(<WeekCalendarGrid events={[EVENT]} renderEventTooltip={() => <div>Tooltip của buổi</div>} />);
    const card = (await screen.findAllByText("Lớp tối"))[0];
    fireEvent.mouseEnter(card.closest(".relative") as HTMLElement);
    // Radix Tooltip dựng thêm một bản ẩn (role=tooltip) cho trình đọc màn hình nên có thể có nhiều hơn một phần tử.
    expect(screen.getAllByText("Tooltip của buổi").length).toBeGreaterThan(0);

    // FullCalendar gắn popover vào trong lịch; jsdom không có bố cục để bấm "+N" thật nên gắn phần tử giống hệt.
    const popover = document.createElement("div");
    popover.className = "fc-popover";
    await act(async () => {
      document.querySelector(".fc")!.appendChild(popover);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(screen.queryByText("Tooltip của buổi")).toBeNull();
    fireEvent.mouseEnter(card.closest(".relative") as HTMLElement);
    expect(screen.queryByText("Tooltip của buổi")).toBeNull();

    await act(async () => {
      popover.remove();
      await new Promise((r) => setTimeout(r, 0));
    });
    fireEvent.mouseEnter(card.closest(".relative") as HTMLElement);
    // Radix Tooltip dựng thêm một bản ẩn (role=tooltip) cho trình đọc màn hình nên có thể có nhiều hơn một phần tử.
    expect(screen.getAllByText("Tooltip của buổi").length).toBeGreaterThan(0);
  });
});
