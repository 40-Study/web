import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const report = vi.hoisted(() => vi.fn());

vi.mock("@/services/study-assist.service", async (orig) => ({
  ...(await orig<typeof import("@/services/study-assist.service")>()),
  studyAssistService: { report },
}));
vi.mock("./study-report-dashboard", () => ({ StudyReportDashboard: () => null }));

import { StudyTeacherPanel } from "./study-teacher-panel";

const row = {
  user_id: "u1",
  answered: 0,
  correct: 0,
  timed_out: 0,
  response_score: null,
  comprehension_score: null,
  results: [],
  observed_seconds: 0,
  on_tab_percentage: null,
  timeline: null,
};

describe("StudyTeacherPanel report truncation notice", () => {
  beforeEach(() => report.mockReset());

  it("shows the notice when the backend truncated the report", async () => {
    report.mockResolvedValue({ reports: [row], truncated: true });
    render(<StudyTeacherPanel scope={{ lesson_id: "lesson-1" }} />);
    expect(await screen.findByRole("note")).toBeTruthy();
    expect(screen.getByText("Chỉ hiển thị 1.000 học viên đầu tiên.")).toBeTruthy();
  });

  it("shows no notice when the report is complete", async () => {
    report.mockResolvedValue({ reports: [row], truncated: false });
    render(<StudyTeacherPanel scope={{ lesson_id: "lesson-1" }} />);
    await screen.findByText("Tổng quan nhịp học của lớp");
    expect(screen.queryByRole("note")).toBeNull();
  });
});
