/**
 * Tab "Tổng quan" của trang Thống kê: một lần gọi GET /teacher/analytics/overview cho 6 chỉ số và 6 biểu đồ.
 * jsdom không có kích thước nên recharts không vẽ; test kiểm tra phần web tự dựng (chỉ số, tiêu đề, mô tả, trạng thái rỗng).
 */
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { OverviewSection } from "./overview-section";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import type { TeacherAnalyticsOverview } from "@/services/teacher-analytics-overview.service";

const MONTHS = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];

function overview(over: Partial<TeacherAnalyticsOverview> = {}): TeacherAnalyticsOverview {
  return {
    months: 6,
    from: "2026-07-01",
    to: "2026-12-05",
    summary: {
      total_students: 11,
      class_count: 3,
      sessions_completed: 50,
      attendance_rate: 0.8933,
      submission_rate: 0.625,
      on_time_rate: 1,
      quiz_attempts: 9,
      quiz_average_percent: 40.7,
      revenue_net: 988200,
    },
    enrollment_trend: MONTHS.map((month, i) => ({ month, new_students: i === 2 ? 2 : 0, cumulative: i < 2 ? 0 : 2 })),
    attendance_by_class: [{ class_id: "k1", class_name: "Lớp K", present: 8, late: 1, absent: 1, excused: 0, rate: 0.9 }],
    assignment_submissions: [
      { assignment_id: "a1", title: "Bài 1", class_name: "Lớp K", students: 4, submitted: 3, on_time: 2, late: 1, missing: 1 },
    ],
    quiz_scores: {
      attempts: 9,
      average_percent: 40.7,
      pass_rate: 0.1111,
      buckets: [
        { label: "0-20", count: 3 },
        { label: "20-40", count: 2 },
        { label: "40-60", count: 0 },
        { label: "60-80", count: 3 },
        { label: "80-100", count: 1 },
      ],
    },
    revenue_by_month: MONTHS.map((month, i) => ({ month, gross: i === 2 ? 1098000 : 0, platform_fee: i === 2 ? 109800 : 0, net: i === 2 ? 988200 : 0, orders: i === 2 ? 2 : 0 })),
    top_lessons: [{ lesson_id: "l1", title: "Branch và merge", course_title: "Git", viewers: 3, views: 5, completed: 2, avg_watched_pct: 80 }],
    ...over,
  };
}

const EMPTY = overview({
  summary: {
    total_students: 0, class_count: 0, sessions_completed: 0, attendance_rate: null, submission_rate: null, on_time_rate: null,
    quiz_attempts: 0, quiz_average_percent: null, revenue_net: 0,
  },
  enrollment_trend: MONTHS.map((month) => ({ month, new_students: 0, cumulative: 0 })),
  attendance_by_class: [],
  assignment_submissions: [],
  quiz_scores: { attempts: 0, average_percent: null, pass_rate: null, buckets: [] },
  revenue_by_month: MONTHS.map((month) => ({ month, gross: 0, platform_fee: 0, net: 0, orders: 0 })),
  top_lessons: [],
});

beforeEach(() => resetMockApi());
afterEach(() => vi.restoreAllMocks());

describe("OverviewSection", () => {
  it("gọi một endpoint của chính giảng viên và hiện chỉ số + đủ 6 thẻ biểu đồ", async () => {
    mockApi.get.mockResolvedValue(envelope(overview()));
    renderWithProviders(<OverviewSection />);

    const kpis = await screen.findByLabelText("Chỉ số chính");
    expect(kpis.textContent).toContain("11");
    expect(kpis.textContent).toContain("89%");
    expect(kpis.textContent).toContain("63%");
    expect(kpis.textContent).toContain("100%");
    expect(kpis.textContent).toContain("41%");
    expect(kpis.textContent).toMatch(/988\.200/);

    for (const title of [
      "Học viên theo thời gian",
      "Điểm danh theo lớp",
      "Nộp bài tập",
      "Phân bố điểm bài kiểm tra",
      "Doanh thu",
      "Bài học được xem nhiều",
    ]) {
      expect(screen.getByRole("group", { name: title })).toBeTruthy();
    }
    expect(screen.queryByText(/Chưa có/)).toBeNull();
    expect(mockApi.get).toHaveBeenCalledWith("/teacher/analytics/overview", { params: { months: 6 } });
  });

  it("chưa có dữ liệu: mỗi biểu đồ có trạng thái rỗng riêng, tỉ lệ hiện '—' chứ không phải 0%", async () => {
    mockApi.get.mockResolvedValue(envelope(EMPTY));
    renderWithProviders(<OverviewSection />);

    expect(await screen.findByText("Chưa có học viên")).toBeTruthy();
    for (const title of [
      "Chưa có dữ liệu điểm danh",
      "Chưa có bài tập đã xuất bản",
      "Chưa có lượt làm bài kiểm tra",
      "Chưa có doanh thu",
      "Chưa có lượt học",
    ]) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    expect(screen.getByLabelText("Chỉ số chính").textContent).not.toContain("0%");
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3);
  });

  it("lỗi tải: hiện lỗi có nút Thử lại thay vì trang trống", async () => {
    mockApi.get.mockRejectedValue(Object.assign(new Error("Request failed"), { response: { status: 500 } }));
    renderWithProviders(<OverviewSection />);
    expect(await screen.findByRole("button", { name: "Thử lại" })).toBeTruthy();
    expect(screen.queryByLabelText("Chỉ số chính")).toBeNull();
  });
});
