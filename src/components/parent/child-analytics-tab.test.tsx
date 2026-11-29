/**
 * G6/G7/G8: tab "Phân tích" của phụ huynh. Mock api theo ĐÚNG shape backend #163 (insights, recommended-courses) và
 * contract C1 (focus, ai-report). Route C1 chưa có (404/501) phải hiện "chưa có dữ liệu", KHÔNG ẩn thẻ báo cáo.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { ChildAnalyticsTab } from "./child-analytics-tab";
import { ApiError, NotFoundError } from "@/lib/errors";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import type { ChildAiReport, ChildFocus, ChildInsights } from "@/services/parent-dashboard.service";

const insights = (period: "week" | "month"): ChildInsights => ({
  period,
  range: { from: "2026-11-22T17:00:00Z", to: "2026-11-29T17:00:00Z" },
  previous_range: { from: "2026-11-15T17:00:00Z", to: "2026-11-22T17:00:00Z" },
  metrics: {
    average_score: { value: 82.5, previous: 75, trend: "up", formula: "Trung bình điểm" },
    submitted_count: { value: 4, formula: "Số bài đã nộp" },
    overdue_count: { value: 1, formula: "Số bài quá hạn" },
    attendance_rate: { value: null, previous: null, trend: "flat", formula: "Tỷ lệ chuyên cần" },
  },
  series: [
    // 23/11 00:00 giờ VN = 22/11 17:00 UTC: nhãn trục phải là ngày VN, không theo múi giờ máy.
    { bucket_start: "2026-11-22T17:00:00Z", average_score: 80, submitted_count: 2 },
    { bucket_start: "2026-11-23T17:00:00Z", average_score: null, submitted_count: 0 },
  ],
  notes: [period === "week" ? "Điểm tuần này cao hơn tuần trước." : "Ghi chú tháng"],
});

const focus: ChildFocus = {
  period: "week",
  series: [{ bucket_start: "2026-11-22T17:00:00Z", focus_score: 71, study_minutes: 45 }],
};

const report: ChildAiReport = {
  summary: "Con học đều, cần chú ý bài quá hạn.",
  attendance: { value: 90, text: "Đi học đầy đủ" },
  attitude: { value: null, text: "Nộp bài đúng hạn phần lớn" },
  focus: { value: 71, text: "Tập trung khá" },
  progress_vs_goal: { value: 60, text: "Đạt 60% mục tiêu" },
  risk_level: "medium",
  generated_at: "2026-11-29T03:00:00Z",
  source: "rule_based",
};

type Routes = Partial<Record<"insights" | "focus" | "ai-report" | "recommended-courses", (period?: string) => unknown>>;

function mockRoutes(routes: Routes) {
  mockApi.get.mockImplementation((url: string, config?: { params?: { period?: string } }) => {
    const key = url.split("/").pop() as keyof Routes;
    const handler = routes[key];
    if (!handler) return Promise.reject(new Error(`unmocked ${url}`));
    try {
      return Promise.resolve(envelope(handler(config?.params?.period)));
    } catch (e) {
      return Promise.reject(e);
    }
  });
}

const callsTo = (suffix: string) => mockApi.get.mock.calls.filter(([url]) => String(url).endsWith(suffix));

beforeEach(() => resetMockApi());

describe("ChildAnalyticsTab", () => {
  it("vẽ insights, focus, báo cáo nhận xét có ghi nguồn rule_based, và khoá gợi ý có link + lý do", async () => {
    mockRoutes({
      insights: (p) => insights(p as "week"),
      focus: () => focus,
      "ai-report": () => report,
      "recommended-courses": () => ({ items: [{ id: "co1", title: "Go cơ bản", slug: "go-co-ban", level: "beginner", is_free: true, total_lessons: 12, reason: "Con đang học lớp Go" }] }),
    });
    renderWithProviders(<ChildAnalyticsTab childId="c1" canViewGrades canViewAttendance />);

    expect(await screen.findByText("82,5%")).toBeTruthy();
    expect(screen.getByText(/Tăng so với tuần trước \(75%\)/)).toBeTruthy();
    expect(screen.getByText("Chưa có dữ liệu trong kỳ")).toBeTruthy();
    expect(screen.getByText("Điểm tuần này cao hơn tuần trước.")).toBeTruthy();
    // Bảng ẩn của biểu đồ: nhãn ngày theo giờ VN.
    expect(screen.getAllByText("23/11").length).toBeGreaterThan(0);

    const reportCard = (await screen.findByText(report.summary)).closest("section") as HTMLElement;
    expect(within(reportCard).getByText("Nguy cơ bỏ dở: trung bình")).toBeTruthy();
    expect(within(reportCard).getByTestId("ai-report-source").textContent).toMatch(/Tổng hợp tự động theo quy tắc/);
    expect(within(reportCard).getByText("Đạt 60% mục tiêu")).toBeTruthy();

    const link = await screen.findByRole("link", { name: "Go cơ bản" });
    expect(link.getAttribute("href")).toBe("/courses/go-co-ban");
    expect(screen.getByText("Con đang học lớp Go")).toBeTruthy();
    expect(screen.getByText("71")).toBeTruthy();
  });

  it("đổi sang 30 ngày thì gọi lại với period=month", async () => {
    mockRoutes({ insights: (p) => insights(p as "week"), focus: () => focus, "ai-report": () => report, "recommended-courses": () => ({ items: [] }) });
    renderWithProviders(<ChildAnalyticsTab childId="c1" canViewGrades canViewAttendance />);
    await screen.findByText("Điểm tuần này cao hơn tuần trước.");
    fireEvent.click(screen.getByRole("radio", { name: "30 ngày" }));
    expect(await screen.findByText("Ghi chú tháng")).toBeTruthy();
    expect(callsTo("/insights").some(([, cfg]) => cfg?.params?.period === "month")).toBe(true);
  });

  it("focus/ai-report chưa có (404, 501) thì hiện câu chưa có dữ liệu, không retry, thẻ báo cáo vẫn hiện", async () => {
    mockRoutes({
      insights: () => insights("week"),
      focus: () => {
        throw new NotFoundError("Cannot GET");
      },
      "ai-report": () => {
        throw new ApiError(501, "NOT_IMPLEMENTED", "x");
      },
      "recommended-courses": () => ({ items: [] }),
    });
    renderWithProviders(<ChildAnalyticsTab childId="c1" canViewGrades canViewAttendance />);
    expect(await screen.findByText(/Chưa có dữ liệu tập trung/)).toBeTruthy();
    expect(await screen.findByText(/Chưa có báo cáo nhận xét cho kỳ này/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Báo cáo nhận xét" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(callsTo("/focus")).toHaveLength(1));
    expect(callsTo("/ai-report")).toHaveLength(1);
  });

  it("phụ huynh bị tắt quyền xem điểm thì nói đúng lý do thay vì 'chưa có dữ liệu'", async () => {
    const data = insights("week");
    data.metrics.average_score = { value: null, previous: null, trend: "flat", formula: "x" };
    mockRoutes({ insights: () => data, focus: () => focus, "ai-report": () => report, "recommended-courses": () => ({ items: [] }) });
    renderWithProviders(<ChildAnalyticsTab childId="c1" canViewGrades={false} canViewAttendance />);
    expect(await screen.findByText("Bạn chưa được cấp quyền xem điểm")).toBeTruthy();
  });
});
