import { describe, expect, it } from "vitest";
import { summarizeStudyReports } from "./study-report-summary";
import type { StudyReport } from "@/services/study-assist.service";
const report = (id: string, extra: Partial<StudyReport> = {}): StudyReport => ({
  user_id: id,
  answered: 0,
  correct: 0,
  timed_out: 0,
  response_score: null,
  comprehension_score: null,
  results: [],
  observed_seconds: 0,
  on_tab_percentage: null,
  timeline: null,
  ...extra,
});
describe("study report aggregation", () => {
  it("keeps missing evidence empty rather than inventing a score", () => {
    const value = summarizeStudyReports([report("unknown")]);
    expect(value.learners).toBe(0);
    expect(value.comprehension).toBeNull();
    expect(value.presence).toBeNull();
    expect(value.response).toBeNull();
  });
  it("weights response by attempts and presence by measured seconds", () => {
    const value = summarizeStudyReports([
      report("one", {
        answered: 1,
        correct: 1,
        response_score: 100,
        comprehension_score: 100,
        observed_seconds: 60,
        timeline: { 0: { seconds: 60, on_tab_seconds: 60, pauses: 1, rewinds: 2 } },
      }),
      report("many", {
        answered: 9,
        timed_out: 9,
        response_score: 0,
        comprehension_score: 0,
        observed_seconds: 180,
        timeline: { 0: { seconds: 180, on_tab_seconds: 90, pauses: 2, rewinds: 4 } },
      }),
    ]);
    expect(value.response).toBe(10);
    expect(value.presence).toBe(63);
    expect(value.comprehension).toBe(50);
    expect(value.needsReview).toBe(1);
    expect(value.rewinds).toBe(6);
    expect(value.pauses).toBe(3);
    expect(value.points).toHaveLength(1);
  });
});
