import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TodaySessions } from "@/components/common/today-sessions";

// Đồng hồ ghim: thứ Tư 02/12/2026 15:00 (giờ tường).
const now = new Date(2026, 11, 2, 15, 0);
const at = (h: number, m = 0) => new Date(2026, 11, 2, h, m);

describe("TodaySessions", () => {
  it("mặc định: cột giờ là khoảng giờ, đếm theo 'buổi'", () => {
    render(<TodaySessions now={now} items={[{ id: "a", start: at(19), end: at(21), title: "Lớp K12" }]} />);
    expect(screen.getByText("19:00–21:00")).toBeTruthy();
    expect(screen.getByText("1 buổi")).toBeTruthy();
  });

  it("timeLabel thay cột giờ; unit đổi danh từ đếm và dòng '+ N … nữa'", () => {
    render(
      <TodaySessions
        now={now}
        limit={1}
        unit="mục"
        items={[
          { id: "a", start: at(22, 4), end: at(22, 4), title: "Bài tập: Bài 1", timeLabel: "Hạn 22:04" },
          { id: "b", start: at(23), end: at(23, 30), title: "Live" },
        ]}
      />,
    );
    expect(screen.getByText("Hạn 22:04")).toBeTruthy();
    expect(screen.queryByText("22:04–22:04")).toBeNull();
    expect(screen.getByText("2 mục")).toBeTruthy();
    expect(screen.getByText("+ 1 mục nữa")).toBeTruthy();
  });
});
