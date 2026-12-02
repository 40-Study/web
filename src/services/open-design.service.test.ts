import { beforeEach, describe, expect, it, vi } from "vitest";
import { INVALID_ARTIFACT_COPY } from "@/lib/open-design/project";

const post = vi.fn();
vi.mock("@/lib/api-client", () => ({ api: { post: (...args: unknown[]) => post(...args) } }));

import { openDesignService } from "./open-design.service";

const input = {
  request_id: "r1",
  output: "slides",
  skills: [],
  history: [],
  prompt: "p",
  count: 2,
  documents: [],
} as never;

describe("openDesignService.generate invalid artifact", () => {
  beforeEach(() => post.mockReset());

  it("rejects with Vietnamese copy instead of a raw Zod message", async () => {
    post.mockResolvedValue({ data: { data: { message: "ok", artifact: { kind: "slides" } } } });
    const error = await openDesignService.generate(input, new AbortController().signal).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe(INVALID_ARTIFACT_COPY);
    expect((error as Error).message).not.toMatch(/Invalid|expected|Required/);
  });
});
