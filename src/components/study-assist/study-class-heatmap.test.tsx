import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { StudyReport } from "@/services/study-assist.service";
import { StudyClassHeatmap } from "./study-class-heatmap";

const report = (over: Partial<StudyReport>): StudyReport => ({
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
  ...over,
});

describe("StudyClassHeatmap", () => {
  it("gộp mốc 30 giây của cả lớp thành ô 1 phút", () => {
    render(
      <StudyClassHeatmap
        reports={[
          report({ user_id: "a", timeline: { "0": { seconds: 30, on_tab_seconds: 30, pauses: 0, rewinds: 1 }, "30": { seconds: 30, on_tab_seconds: 0, pauses: 1, rewinds: 0 } } }),
          report({ user_id: "b", timeline: { "0": { seconds: 30, on_tab_seconds: 30, pauses: 0, rewinds: 0 }, "60": { seconds: 30, on_tab_seconds: 30, pauses: 0, rewinds: 0 } } }),
        ]}
      />
    );
    expect(screen.getByRole("heading", { name: "Heatmap lớp theo phút" })).toBeTruthy();
    expect(screen.getByText(/Mỗi ô là 1 phút/)).toBeTruthy();
    // phút 00:00 gồm 3 mốc 30s: 90 giây quan sát, 60 giây ở tab = 67%
    expect(screen.getByLabelText(/^00:00: 67% thời gian ở tab; 1 dừng; 1 xem lại/)).toBeTruthy();
    expect(screen.getByLabelText(/^01:00: /)).toBeTruthy();
    expect(screen.queryByLabelText(/^00:30: /)).toBeNull();
  });

  it("không có dữ liệu thì không hiện gì", () => {
    const { container } = render(<StudyClassHeatmap reports={[report({})]} />);
    expect(container.firstChild).toBeNull();
  });
});
