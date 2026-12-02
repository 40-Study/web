/**
 * Lịch dạng danh sách (mobile): nhóm theo ngày trong khoảng đang xem, mỗi buổi có giờ, tên và nút "Chi tiết" ≥ 44px.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ScheduleAgendaList } from "./schedule-agenda-list";
import type { ScheduleEvent } from "./week-calendar-grid";

const at = (d: string, h: string) => new Date(`${d}T${h}:00`).toISOString();
const ev = (id: string, day: string, start: string, end: string, extra: Partial<ScheduleEvent> = {}): ScheduleEvent => ({
  id, title: id, startTime: at(day, start), endTime: at(day, end), type: "video", status: "upcoming", kind: "class-session", ...extra,
});
// Tuần 30/11 (T2) – 06/12/2026.
const START = new Date("2026-11-30T00:00:00");
const END = new Date("2026-12-07T00:00:00");
const NOW = new Date("2026-12-02T10:00:00");

describe("ScheduleAgendaList", () => {
  it("nhóm theo ngày (bỏ ngày trống), sắp theo giờ, tô 'Hôm nay'; bỏ buổi ngoài khoảng và mục lịch lặp chưa trải", () => {
    render(
      <ScheduleAgendaList
        start={START}
        end={END}
        now={NOW}
        events={[
          ev("Lớp B", "2026-12-02", "19:00", "21:00", { location: "P.301", tag: "Cá nhân" }),
          ev("Lớp A", "2026-12-02", "08:00", "09:30"),
          ev("Lớp C", "2026-12-04", "18:00", "20:00"),
          ev("Ngoài khoảng", "2026-12-08", "08:00", "09:00"),
          ev("Lặp tuần", "2026-12-03", "08:00", "09:00", { weekly: { daysOfWeek: [4], startTime: "08:00", endTime: "09:00" } }),
        ]}
      />,
    );
    const sections = screen.getAllByRole("region");
    expect(sections).toHaveLength(2);
    const wed = sections[0];
    expect(wed.textContent).toContain("Hôm nay");
    const rows = within(wed).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining("08:00–09:30Lớp A"), expect.stringContaining("19:00–21:00Lớp B")]);
    expect(rows[1].textContent).toContain("P.301 · Cá nhân");
    expect(sections[1].textContent).not.toContain("Hôm nay");
    expect(screen.queryByText("Ngoài khoảng")).toBeNull();
    expect(screen.queryByText("Lặp tuần")).toBeNull();
  });

  it("nút 'Chi tiết' ≥ 44px gọi onEventClick với đúng buổi", () => {
    const onEventClick = vi.fn();
    render(<ScheduleAgendaList start={START} end={END} now={NOW} onEventClick={onEventClick} events={[ev("Lớp A", "2026-12-03", "08:00", "09:00")]} />);
    const button = screen.getByRole("button", { name: "Chi tiết: Lớp A, 08:00" });
    expect(button.className).toContain("min-h-[44px]");
    fireEvent.click(button);
    expect(onEventClick).toHaveBeenCalledWith(expect.objectContaining({ id: "Lớp A" }));
  });

  it("không có buổi nào trong khoảng: báo rỗng", () => {
    render(<ScheduleAgendaList start={START} end={END} now={NOW} events={[]} />);
    expect(screen.getByText("Không có buổi nào trong khoảng này.")).toBeTruthy();
  });
});
