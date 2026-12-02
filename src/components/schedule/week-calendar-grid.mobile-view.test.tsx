/**
 * P-06 / Q20 (QA3 261104): ở 390px lưới tuần 7 cột bị cắt chữ. Màn hình hẹp mở ở chế độ Ngày (vẫn đổi được),
 * desktop giữ nguyên chế độ Tuần.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Calendar } from "@fullcalendar/core";
import WeekCalendarGrid from "./week-calendar-grid";

const originalWidth = window.innerWidth;
afterEach(() => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
});

function renderAtWidth(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  render(<WeekCalendarGrid events={[]} />);
  return screen.getByLabelText("Chế độ xem lịch") as HTMLSelectElement;
}

describe("WeekCalendarGrid — chế độ xem mặc định theo bề rộng", () => {
  it("390px: mở ở chế độ Ngày, và vẫn đổi sang Tuần được", () => {
    const select = renderAtWidth(390);
    expect(select.value).toBe("timeGridDay");
    expect(document.querySelector(".fc-timeGridDay-view")).not.toBeNull();

    fireEvent.change(select, { target: { value: "timeGridWeek" } });
    expect(document.querySelector(".fc-timeGridWeek-view")).not.toBeNull();
  });

  it("1280px: giữ chế độ Tuần như cũ", () => {
    const select = renderAtWidth(1280);
    expect(select.value).toBe("timeGridWeek");
    expect(document.querySelector(".fc-timeGridWeek-view")).not.toBeNull();
  });
});

// N-09 (QA4 261123): lịch của con (phụ huynh xem) từng ghi "Lịch của tôi" ở cột trái.
describe("WeekCalendarGrid — tiêu đề cột trái", () => {
  it("mặc định 'Lịch của tôi'; trang gọi đổi được", () => {
    const { unmount } = render(<WeekCalendarGrid events={[]} />);
    expect(screen.getByText("Lịch của tôi")).toBeTruthy();
    unmount();
    render(<WeekCalendarGrid events={[]} railLabel="Lịch học của con" />);
    expect(screen.getByText("Lịch học của con")).toBeTruthy();
    expect(screen.queryByText("Lịch của tôi")).toBeNull();
  });
});

// Lịch giảng dạy bật agendaView: dưới 640px mở sẵn "Danh sách" (nhóm theo ngày), vẫn đổi sang Ngày/Tuần được.
describe("WeekCalendarGrid — chế độ Danh sách (agendaView)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("390px + agendaView: mặc định 'Danh sách', lưới ẩn; đổi sang Ngày thì lưới hiện lại", () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    render(<WeekCalendarGrid events={[]} agendaView />);
    const select = screen.getByLabelText("Chế độ xem lịch") as HTMLSelectElement;
    expect(select.value).toBe("agenda");
    expect(screen.getByText("Không có buổi nào trong khoảng này.")).toBeTruthy();
    expect(document.querySelector(".calendar-surface")?.className).toContain("hidden");

    fireEvent.change(select, { target: { value: "timeGridDay" } });
    expect(select.value).toBe("timeGridDay");
    expect(document.querySelector(".calendar-surface")?.className).not.toContain("hidden");
    expect(document.querySelector(".fc-timeGridDay-view")).not.toBeNull();
    expect(screen.queryByText("Không có buổi nào trong khoảng này.")).toBeNull();

    fireEvent.change(select, { target: { value: "timeGridWeek" } });
    expect(document.querySelector(".fc-timeGridWeek-view")).not.toBeNull();
  });

  it("1280px + agendaView: vẫn mở Tuần; không có agendaView thì không có mục 'Danh sách'", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    const { unmount } = render(<WeekCalendarGrid events={[]} agendaView />);
    const select = screen.getByLabelText("Chế độ xem lịch") as HTMLSelectElement;
    expect(select.value).toBe("timeGridWeek");
    expect([...select.options].map((o) => o.textContent)).toContain("Danh sách");
    unmount();
    render(<WeekCalendarGrid events={[]} />);
    const plain = screen.getByLabelText("Chế độ xem lịch") as HTMLSelectElement;
    expect([...plain.options].map((o) => o.textContent)).not.toContain("Danh sách");
  });
});

describe("WeekCalendarGrid — rời chế độ Danh sách vẫn cuộn tới buổi sớm nhất", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("390px + agendaView: đổi từ Danh sách sang Tuần (cùng khoảng) thì lưới vẫn cuộn tới khung 18:30", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    const scroll = vi.spyOn(Calendar.prototype, "scrollToTime").mockImplementation(() => {});
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    const now = new Date();
    const at = (h: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate(), h).toISOString();
    render(
      <WeekCalendarGrid
        agendaView
        events={[{ id: "e1", title: "Lớp tối", startTime: at(19), endTime: at(21), type: "video", status: "upcoming", kind: "class-session" }]}
      />,
    );
    // Lần mount đầu có thể cuộn một lần ở chế độ Tuần trước khi chuyển sang Danh sách; điều cần kiểm là lúc đổi chế độ.
    await new Promise((r) => setTimeout(r, 20));
    scroll.mockClear();
    // Tuần: cùng khoảng với lưới đang chạy ẩn, trước đây bị coi là "đã cuộn" nên lưới đứng ở 07:00.
    fireEvent.change(screen.getByLabelText("Chế độ xem lịch"), { target: { value: "timeGridWeek" } });
    await waitFor(() => expect(scroll).toHaveBeenCalledWith("18:30:00"));
  });
});
