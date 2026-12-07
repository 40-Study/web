import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const post = vi.fn();
const get = vi.fn();
vi.mock("@/lib/api-client", () => ({
  api: { post: (...args: unknown[]) => post(...args), get: (...args: unknown[]) => get(...args) },
  refreshSession: vi.fn(),
}));

import { studyAssistService } from "./study-assist.service";

const quizSet = {
  id: "qs-1",
  issued_at: "2026-12-03T03:00:00Z",
  deadline: "2026-12-03T03:02:00Z",
  window_start: 60,
  window_end: 360,
  questions: [{ id: "q1", question: "?", options: ["a", "b", "c", "d"], concept_tag: "x", source_start: 70, source_end: 90 }],
};

beforeEach(() => {
  post.mockReset();
  get.mockReset();
});

describe("studyAssistService.triggerIntervention", () => {
  it("gửi scope, trigger_sec và reason rồi trả quiz_set (body bọc trong data)", async () => {
    post.mockResolvedValue({ status: 200, data: { data: { quiz_set: quizSet } } });
    await expect(
      studyAssistService.triggerIntervention({ lesson_id: "l1" }, 312.5, "Rời tab")
    ).resolves.toEqual(quizSet);
    expect(post).toHaveBeenCalledWith(
      "/study-assist/intervention/trigger",
      { lesson_id: "l1", trigger_sec: 312.5, reason: "Rời tab" },
      expect.objectContaining({ timeout: 100_000 })
    );
  });

  it("chấp nhận body trần {quiz_set} đúng như hợp đồng", async () => {
    post.mockResolvedValue({ status: 200, data: { quiz_set: quizSet } });
    await expect(studyAssistService.triggerIntervention({ session_id: "s1" }, 10, "r")).resolves.toEqual(quizSet);
  });

  it("204 (cooldown, thi, không đủ kiến thức) và 409 (đã có gói mở) đều trả null", async () => {
    post.mockResolvedValueOnce({ status: 204, data: "" });
    await expect(studyAssistService.triggerIntervention({ lesson_id: "l1" }, 1, "r")).resolves.toBeNull();
    post.mockRejectedValueOnce(new ApiError(409, "QUIZ_OPEN", "đã có quiz"));
    await expect(studyAssistService.triggerIntervention({ lesson_id: "l1" }, 1, "r")).resolves.toBeNull();
  });

  it("lỗi khác 409 được ném tiếp", async () => {
    post.mockRejectedValue(new ApiError(403, "FORBIDDEN", "no"));
    await expect(studyAssistService.triggerIntervention({ lesson_id: "l1" }, 1, "r")).rejects.toMatchObject({ status: 403 });
  });
});

describe("studyAssistService.submitIntervention", () => {
  it("map quiz_set_id + answers và trả kết quả chấm", async () => {
    const result = { correct: 1, total: 1, timed_out: false, results: [] };
    post.mockResolvedValue({ status: 200, data: { data: result } });
    const answers = [{ question_id: "q1", choice: null }];
    await expect(studyAssistService.submitIntervention("qs-1", answers)).resolves.toEqual(result);
    expect(post).toHaveBeenCalledWith("/study-assist/intervention/submit", { quiz_set_id: "qs-1", answers });
  });
});

describe("studyAssistService.getSessionAnalytics", () => {
  const analytics = {
    kpis: { focus_score: 80, on_tab_pct: 90, gaze_aligned_pct: null, quiz_correct: 1, quiz_total: 2, recovery_rate: null },
    attention_bins: [],
    quiz_interventions: [],
    chapters: [],
  };

  it("gửi scope và user_id (giáo viên/phụ huynh) qua query", async () => {
    get.mockResolvedValue({ data: { data: analytics } });
    await expect(studyAssistService.getSessionAnalytics({ session_id: "s1" }, "u9")).resolves.toEqual(analytics);
    expect(get).toHaveBeenCalledWith("/study-assist/session-analytics", {
      params: { session_id: "s1", user_id: "u9" },
      signal: undefined,
    });
  });

  it("không gửi user_id khi học viên xem chính mình", async () => {
    get.mockResolvedValue({ data: analytics });
    await studyAssistService.getSessionAnalytics({ lesson_id: "l1" });
    expect(get).toHaveBeenCalledWith("/study-assist/session-analytics", { params: { lesson_id: "l1" }, signal: undefined });
  });
});
