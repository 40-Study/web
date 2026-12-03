import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";
import { emptyBin } from "@/lib/attention-bins";
import { postAttentionBin, triggerStudyIntervention } from "./study-attention.service";

const scope = { session_id: "s1" };

describe("postAttentionBin", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("keeps the original observe fields and adds the bin fields", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ status: 200, data: {} } as never);
    const bin = { ...emptyBin(60), seconds: 30, on_tab_seconds: 28, focus_score: 91, state: "focused" as const };
    await postAttentionBin(scope, bin, "id-1");
    expect(post).toHaveBeenCalledWith(
      "/study-assist/observe",
      expect.objectContaining({
        session_id: "s1",
        id: "id-1",
        position: 60,
        seconds: 30,
        on_tab_seconds: 28,
        pauses: 0,
        rewinds: 0,
        bin_start_sec: 60,
        focus_score: 91,
        state: "focused",
        camera_mode: "off",
        calibration_quality: "none",
      })
    );
  });
});

describe("triggerStudyIntervention", () => {
  const input = { trigger_sec: 321.5, reason: "off_tab_30s" };
  const set = { id: "q1", questions: [] };

  it("returns the quiz set on 200 (wrapped or bare)", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ status: 200, data: { quiz_set: set } } as never);
    await expect(triggerStudyIntervention(scope, input)).resolves.toBe(set);
    expect(post).toHaveBeenCalledWith("/study-assist/intervention/trigger", { ...scope, ...input });
    post.mockResolvedValue({ status: 200, data: { data: { quiz_set: set } } } as never);
    await expect(triggerStudyIntervention(scope, input)).resolves.toBe(set);
  });

  it("returns null on 204 and on 409 (a set is already open)", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ status: 204, data: "" } as never);
    await expect(triggerStudyIntervention(scope, input)).resolves.toBeNull();
    post.mockRejectedValue(new ApiError(409, "QUIZ_OPEN", "open"));
    await expect(triggerStudyIntervention(scope, input)).resolves.toBeNull();
  });

  it("rethrows other errors", async () => {
    vi.spyOn(api, "post").mockRejectedValue(new ApiError(500, "X", "boom"));
    await expect(triggerStudyIntervention(scope, input)).rejects.toThrow("boom");
  });
});
