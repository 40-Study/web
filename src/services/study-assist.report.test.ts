import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@/lib/api-client", () => ({ api: { post: (...args: unknown[]) => post(...args) } }));

import { studyAssistService } from "./study-assist.service";

const scope = { lesson_id: "lesson-1" } as const;

describe("studyAssistService.report", () => {
  beforeEach(() => post.mockReset());

  it("returns the rows and truncated=true when the class is over the backend limit", async () => {
    post.mockResolvedValue({ data: { data: [{ user_id: "u1" }], truncated: true } });
    await expect(studyAssistService.report(scope)).resolves.toEqual({
      reports: [{ user_id: "u1" }],
      truncated: true,
    });
    expect(post).toHaveBeenCalledWith("/study-assist/report", scope);
  });

  it("treats a missing truncated flag as false", async () => {
    post.mockResolvedValue({ data: { data: [] } });
    await expect(studyAssistService.report(scope)).resolves.toEqual({ reports: [], truncated: false });
  });
});
