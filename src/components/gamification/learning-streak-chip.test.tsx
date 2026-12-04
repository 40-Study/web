/** B5: chuỗi ngày học ở header học viên — màu theo "đã học hôm nay", nhắc khi sắp đứt, chuỗi 0 chỉ còn biểu tượng. */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LearningStreak } from "@/services/student-insight.service";

let streak: LearningStreak | undefined;
vi.mock("@/hooks/queries/use-student-insights", () => ({ useMyLearningStreak: () => ({ data: streak }) }));

// eslint-disable-next-line import/first
import { LearningStreakChip, activitiesSentence, weekdayLabel } from "./learning-streak-chip";

const days = ["2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];

function make(over: Partial<LearningStreak>): LearningStreak {
  return {
    current_streak: 12,
    longest_streak: 21,
    last_active_date: "2026-12-04",
    inactive_days: 0,
    active_today: true,
    at_risk: false,
    reminder_stage: "none",
    last_7_days: days.map((date, i) => ({ date, active: i !== 1 })),
    activities: ["lesson_progress", "submission"],
    ...over,
  };
}

beforeEach(() => {
  streak = undefined;
});

describe("weekdayLabel", () => {
  it("đọc thứ theo lịch (04/12/2026 là thứ Sáu, 29/11/2026 là Chủ nhật)", () => {
    expect(weekdayLabel("2026-12-04")).toBe("T6");
    expect(weekdayLabel("2026-11-29")).toBe("CN");
    expect(weekdayLabel("bad")).toBe("");
  });
});

describe("activitiesSentence", () => {
  it("dịch mã hoạt động của backend, bỏ mã lạ; rỗng thì câu mặc định", () => {
    expect(activitiesSentence(["lesson_progress", "submission", "live_session_join"])).toBe(
      "Một ngày được tính khi bạn học bài, nộp bài tập hoặc vào buổi học live."
    );
    expect(activitiesSentence(["x"])).toBe("Một ngày được tính khi học bài, nộp bài tập hoặc tham gia buổi học.");
  });
});

describe("LearningStreakChip", () => {
  it("chưa có dữ liệu (vai khác học sinh không gọi API): không vẽ gì", () => {
    const { container } = render(<LearningStreakChip />);
    expect(container.innerHTML).toBe("");
  });

  it("đã học hôm nay: số chuỗi màu streak; bấm mở 7 ngày gần nhất", async () => {
    streak = make({});
    render(<LearningStreakChip />);
    const button = screen.getByRole("button", { name: "Chuỗi học 12 ngày, xem chi tiết" });
    expect(button.textContent).toBe("12");
    expect(button.className).toContain("text-streak");

    await userEvent.setup().click(button);
    expect(screen.getByText("Chuỗi học 12 ngày")).toBeTruthy();
    expect(screen.getByText("Một ngày được tính khi bạn học bài hoặc nộp bài tập.")).toBeTruthy();
    expect(screen.getByText(/Khác “Chuỗi ngày học” ở trang Xu/)).toBeTruthy();
    expect(screen.getByText(/dài nhất 21/)).toBeTruthy();
    const week = screen.getByRole("list", { name: "7 ngày gần nhất" });
    expect(week.querySelectorAll("li")).toHaveLength(7);
    expect(week.textContent).toContain("CN: không học");
    expect(week.textContent).toContain("T6: có học");
  });

  it("chưa học hôm nay (sắp đứt): xám, nhãn đọc rõ, có lời nhắc giữ chuỗi", async () => {
    streak = make({ active_today: false, at_risk: true, inactive_days: 1 });
    render(<LearningStreakChip />);
    const button = screen.getByRole("button", { name: "Chuỗi học 12 ngày, chưa học hôm nay, xem chi tiết" });
    expect(button.className).toContain("text-muted-foreground");
    expect(button.getAttribute("title")).toContain("Học 1 bài hôm nay để giữ chuỗi học 12 ngày");
    await userEvent.setup().click(button);
    expect(screen.getByText("Học 1 bài hôm nay để giữ chuỗi.")).toBeTruthy();
  });

  it("chuỗi 0: chỉ biểu tượng xám, không có số; mở ra thấy lời mời bắt đầu", async () => {
    streak = make({ current_streak: 0, active_today: false, last_7_days: [] });
    render(<LearningStreakChip />);
    const button = screen.getByRole("button", { name: "Chuỗi học: chưa có, xem chi tiết" });
    expect(button.textContent).toBe("");
    await userEvent.setup().click(button);
    expect(screen.getByText("Học 1 bài hôm nay để bắt đầu chuỗi học")).toBeTruthy();
  });
});
