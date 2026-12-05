import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StudyReport } from "@/services/study-assist.service";

const analyticsMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/study-assist.service", async (orig) => ({
  ...(await orig<typeof import("@/services/study-assist.service")>()),
  studyAssistService: { getSessionAnalytics: analyticsMock },
}));

import { renderWithQuery } from "@/test-utils/query-wrapper";
import { StudyReportDashboard } from "./study-report-dashboard";

const report: StudyReport = {
  user_id: "u1",
  user_name: "Nguyễn An",
  answered: 2,
  correct: 1,
  timed_out: 0,
  response_score: 100,
  comprehension_score: 50,
  results: [],
  observed_seconds: 120,
  on_tab_percentage: 80,
  timeline: { "0": { seconds: 30, on_tab_seconds: 24, pauses: 0, rewinds: 0 } },
};

beforeEach(() => {
  analyticsMock.mockReset();
  analyticsMock.mockResolvedValue({
    kpis: { focus_score: 61, on_tab_pct: 80, gaze_aligned_pct: null, quiz_correct: 1, quiz_total: 2, recovery_rate: null },
    attention_bins: [],
    quiz_interventions: [],
    chapters: [],
  });
});

describe("StudyReportDashboard", () => {
  it("hiện heatmap lớp theo phút cùng báo cáo cũ", () => {
    renderWithQuery(<StudyReportDashboard reports={[report]} />);
    expect(screen.getByTestId("class-heatmap")).toBeTruthy();
    expect(screen.getByText("Nguyễn An")).toBeTruthy();
  });

  it("mở chi tiết học viên khi có scope thì tải báo cáo tập trung của đúng học viên đó", async () => {
    renderWithQuery(<StudyReportDashboard reports={[report]} scope={{ session_id: "s1" }} />);
    expect(analyticsMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Chi tiết kết quả Nguyễn An" }));
    expect(await screen.findByText(/Chưa có dữ liệu tập trung/)).toBeTruthy();
    expect(analyticsMock).toHaveBeenCalledWith({ session_id: "s1" }, "u1", expect.anything());
  });

  it("không có scope thì không gọi analytics", () => {
    renderWithQuery(<StudyReportDashboard reports={[report]} />);
    fireEvent.click(screen.getByRole("button", { name: "Chi tiết kết quả Nguyễn An" }));
    expect(analyticsMock).not.toHaveBeenCalled();
  });
});
