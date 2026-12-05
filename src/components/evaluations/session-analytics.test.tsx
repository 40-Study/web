import { cloneElement, type ReactElement } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttentionBin, SessionAnalytics } from "@/types/study-session-analytics";

const analyticsMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/study-assist.service", async (orig) => ({
  ...(await orig<typeof import("@/services/study-assist.service")>()),
  studyAssistService: { getSessionAnalytics: analyticsMock },
}));
// jsdom không có kích thước layout nên ResponsiveContainer không vẽ; cấp kích thước cố định để biểu đồ thật vẫn render.
vi.mock("recharts", async (orig) => {
  const actual = await orig<typeof import("recharts")>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement }) => (
      <div style={{ width: 800, height: 300 }}>{cloneElement(children, { width: 800, height: 300 } as object)}</div>
    ),
  };
});

import { ApiError } from "@/lib/errors";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { SessionAnalyticsReport, SessionAnalyticsView } from "./session-analytics-report";
import { stateDistribution, stateRuns, timelinePoints, weakConcepts } from "./session-analytics-math";

const bin = (start: number, over: Partial<AttentionBin> = {}): AttentionBin => ({
  bin_start_sec: start,
  on_tab_seconds: 30,
  gaze_aligned_seconds: 24,
  taking_notes_seconds: 0,
  look_away_seconds: 0,
  face_absent_seconds: 0,
  drowsy_seconds: 0,
  interaction_count: 3,
  focus_score: 80,
  state: "focused",
  camera_mode: "on",
  calibration_quality: "initial",
  ...over,
});

const analytics = (over: Partial<SessionAnalytics> = {}): SessionAnalytics => ({
  kpis: { focus_score: 72.4, on_tab_pct: 91.2, gaze_aligned_pct: 83.6, quiz_correct: 2, quiz_total: 3, recovery_rate: 66 },
  attention_bins: [
    bin(0),
    bin(30, { state: "drifting", focus_score: 50 }),
    bin(60, { state: "distracted", focus_score: 30 }),
    bin(90, { state: "distracted", focus_score: 28, calibration_quality: "quiz_calibrated" }),
  ],
  quiz_interventions: [
    {
      id: "qi-1",
      trigger_sec: 75,
      reason: "Rời tab 40 giây",
      issued_at: "2026-12-03T03:00:00Z",
      correct: 2,
      total: 3,
      response_seconds: 48.2,
      timed_out: false,
      post_quiz_recovery_score: 71.4,
      weak_concepts: ["call stack"],
      questions: [
        { question_id: "q1", choice: 0, correct_answer: 0, is_correct: true, explanation: "Đúng vì base case.", concept_tag: "base case", source_start: 20, source_end: 40 },
        { question_id: "q2", choice: 1, correct_answer: 2, is_correct: false, explanation: "Stack lưu lời gọi hàm.", concept_tag: "call stack", source_start: 205, source_end: 230 },
      ],
    },
  ],
  chapters: [
    { index: 0, start: 0, end: 300, title: "Giới thiệu đệ quy", key_points: [], student_qas: [], concepts: [] },
    { index: 1, start: 300, end: 600, title: "Call stack", key_points: [], student_qas: [], concepts: [] },
  ],
  ...over,
});

beforeEach(() => {
  analyticsMock.mockReset();
});

describe("SessionAnalyticsView", () => {
  it("hiện KPI, phân bố trạng thái, nhãn chương và chi tiết quiz khi có dữ liệu", () => {
    renderWithQuery(<SessionAnalyticsView analytics={analytics()} />);

    expect(within(screen.getByTestId("kpi-focus")).getByText("72/100")).toBeTruthy();
    expect(within(screen.getByTestId("kpi-on-tab")).getByText("91%")).toBeTruthy();
    expect(within(screen.getByTestId("kpi-gaze")).getByText("84%")).toBeTruthy();
    expect(within(screen.getByTestId("kpi-quiz")).getByText("2/3")).toBeTruthy();
    expect(within(screen.getByTestId("kpi-recovery")).getByText("66%")).toBeTruthy();

    expect(screen.getByTestId("calibration-badge").textContent).toBe("Độ tin cậy cao");
    expect(screen.getByRole("img", { name: /Tập trung 25%, Đang xao nhãng 25%, Mất tập trung 50%/ })).toBeTruthy();
    expect(screen.getByTestId("state-segment-distracted")).toBeTruthy();

    const chapters = screen.getByRole("list", { name: "Các chương" });
    expect(within(chapters).getByText(/C1 \[00:00\]/)).toBeTruthy();
    expect(within(chapters).getByText(/C2 \[05:00\]/)).toBeTruthy();

    // khái niệm yếu kèm [MM:SS] của câu sai, không phải câu đúng
    expect(screen.getByText("call stack")).toBeTruthy();
    expect(screen.getAllByText("[03:25]").length).toBeGreaterThan(0);
  });

  it("bấm marker quiz mở chi tiết, bấm lại thì đóng; [MM:SS] tua video", () => {
    const onSeek = vi.fn();
    renderWithQuery(<SessionAnalyticsView analytics={analytics()} onSeek={onSeek} />);
    expect(screen.queryByText("Stack lưu lời gọi hàm.")).toBeNull();

    const marker = screen.getByRole("button", { name: "Xem quiz tại 01:15" });
    fireEvent.click(marker);
    expect(marker.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Stack lưu lời gọi hàm.")).toBeTruthy();
    expect(screen.getByText(/tập trung lại 71\/100/)).toBeTruthy();

    fireEvent.click(within(screen.getByTestId("quiz-detail-qi-1")).getAllByRole("button", { name: "Xem lại đoạn giảng tại 03:25" })[0]);
    expect(onSeek).toHaveBeenCalledWith(205);

    fireEvent.click(marker);
    expect(screen.queryByText("Stack lưu lời gọi hàm.")).toBeNull();
  });

  it("không bật camera: KPI ánh nhìn và huy hiệu báo rõ, không có số ánh nhìn", () => {
    const camOff = analytics({
      kpis: { focus_score: 70, on_tab_pct: 88, gaze_aligned_pct: null, quiz_correct: 0, quiz_total: 0, recovery_rate: null },
      attention_bins: [bin(0, { camera_mode: "off", gaze_aligned_seconds: null, calibration_quality: "none" }), bin(30, { camera_mode: "off", gaze_aligned_seconds: null, calibration_quality: "none" })],
      quiz_interventions: [],
    });
    renderWithQuery(<SessionAnalyticsView analytics={camOff} />);
    expect(within(screen.getByTestId("kpi-gaze")).getByText("Không bật camera")).toBeTruthy();
    expect(screen.getByTestId("calibration-badge").textContent).toBe("Không bật camera");
    expect(within(screen.getByTestId("kpi-quiz")).getByText("—")).toBeTruthy();
    expect(within(screen.getByTestId("kpi-recovery")).getByText("—")).toBeTruthy();
    expect(screen.getByText("Buổi này chưa có câu hỏi kiểm tra nào được phát.")).toBeTruthy();
  });

  it("chỉ có quiz, chưa có bin: không hiện khối phân bố và huy hiệu độ tin cậy sai", () => {
    renderWithQuery(<SessionAnalyticsView analytics={analytics({ attention_bins: [] })} />);
    expect(screen.queryByTestId("calibration-badge")).toBeNull();
    expect(screen.queryByRole("region", { name: "Phân bố trạng thái tập trung" })).toBeNull();
    expect(screen.getByTestId("quiz-detail-qi-1")).toBeTruthy();
  });

  it("dữ liệu rỗng: hiện trạng thái trống thay vì biểu đồ", () => {
    renderWithQuery(<SessionAnalyticsView analytics={analytics({ attention_bins: [], quiz_interventions: [], chapters: [] })} />);
    expect(screen.getByRole("status").textContent).toContain("Chưa có dữ liệu tập trung");
    expect(screen.queryByTestId("kpi-focus")).toBeNull();
  });
});

describe("SessionAnalyticsReport", () => {
  it("hiện đang tải rồi biểu đồ; gọi API với scope và user_id", async () => {
    analyticsMock.mockResolvedValue(analytics());
    renderWithQuery(<SessionAnalyticsReport scope={{ session_id: "s1" }} userId="u1" />);
    expect(screen.getByRole("status").textContent).toContain("Đang tải");
    expect(await screen.findByTestId("session-analytics")).toBeTruthy();
    expect(analyticsMock).toHaveBeenCalledWith({ session_id: "s1" }, "u1", expect.anything());
  });

  it("403/404: câu trung tính, không có nút Thử lại", async () => {
    analyticsMock.mockImplementation(async () => {
      throw new ApiError(403, "FORBIDDEN", "no");
    });
    renderWithQuery(<SessionAnalyticsReport scope={{ session_id: "s1" }} />);
    expect(await screen.findByText(/Chưa có báo cáo tập trung/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
  });

  it("lỗi mạng/5xx: báo lỗi và cho thử lại", async () => {
    analyticsMock.mockImplementationOnce(async () => {
      throw new ApiError(500, "X", "boom");
    });
    renderWithQuery(<SessionAnalyticsReport scope={{ lesson_id: "l1" }} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Không tải được báo cáo tập trung");
    analyticsMock.mockResolvedValue(analytics());
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await waitFor(() => expect(screen.getByTestId("session-analytics")).toBeTruthy());
  });
});

describe("session analytics math", () => {
  it("gộp bin liên tiếp cùng trạng thái thành dải và tính phân bố", () => {
    const bins = analytics().attention_bins;
    expect(stateRuns(bins)).toEqual([
      { start: 0, end: 30, state: "focused" },
      { start: 30, end: 60, state: "drifting" },
      { start: 60, end: 120, state: "distracted" },
    ]);
    expect(stateDistribution(bins).map((d) => d.percent)).toEqual([25, 25, 50]);
    expect(stateDistribution([]).map((d) => d.percent)).toEqual([0, 0, 0]);
  });

  it("chèn điểm null ở chỗ thiếu bin để đường đứt, không nối thẳng", () => {
    expect(timelinePoints([bin(0), bin(30), bin(120)]).map((p) => [p.t, p.focus_score])).toEqual([
      [0, 80],
      [30, 80],
      [60, null],
      [120, 80],
    ]);
    expect(timelinePoints([])).toEqual([]);
  });

  it("khái niệm yếu lấy mốc sớm nhất của câu sai", () => {
    expect(weakConcepts(analytics().quiz_interventions)).toEqual([{ concept: "call stack", start: 205 }]);
  });
});
