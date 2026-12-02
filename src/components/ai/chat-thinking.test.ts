import { describe, expect, it } from "vitest";
import { mergeThinkingStep, type ChatThinkingEvent } from "./chat-thinking";

const event = (overrides: Partial<ChatThinkingEvent>): ChatThinkingEvent => ({
  id: "step-1",
  kind: "thinking",
  status: "running",
  title: "Đang suy nghĩ",
  ...overrides,
});

describe("mergeThinkingStep", () => {
  it("keeps the original start time when a step is updated", () => {
    const first = mergeThinkingStep([], event({}), 1_000);
    const updated = mergeThinkingStep(first, event({ detail: "bước tiếp" }), 5_000);
    expect(updated).toHaveLength(1);
    expect(updated[0].startedAt).toBe(1_000);
    expect(updated[0].detail).toBe("bước tiếp");
  });
});
