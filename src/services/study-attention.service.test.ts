import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";
import { emptyBin } from "@/lib/attention-bins";
import { postAttentionBin, roomAiNotesService } from "./study-attention.service";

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

describe("roomAiNotesService", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("reads the enabled flag from a wrapped or bare body", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: { data: { enabled: true } } } as never);
    await expect(roomAiNotesService.get("room 1")).resolves.toBe(true);
    expect(get).toHaveBeenCalledWith("/study-assist/rooms/room%201/ai-notes");
    get.mockResolvedValue({ data: { enabled: false } } as never);
    await expect(roomAiNotesService.get("room 1")).resolves.toBe(false);
    get.mockResolvedValue({ data: {} } as never);
    await expect(roomAiNotesService.get("room 1")).resolves.toBe(false);
  });

  it("posts the desired state and returns it", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: { enabled: true } } } as never);
    await expect(roomAiNotesService.set("r", true)).resolves.toBe(true);
    expect(post).toHaveBeenCalledWith("/study-assist/rooms/r/ai-notes", { enabled: true });
    post.mockResolvedValue({ data: {} } as never);
    await expect(roomAiNotesService.set("r", false)).resolves.toBe(false);
  });

  it("propagates errors so the toggle can revert", async () => {
    vi.spyOn(api, "post").mockRejectedValue(new ApiError(403, "FORBIDDEN", "no"));
    await expect(roomAiNotesService.set("r", true)).rejects.toThrow("no");
  });
});
