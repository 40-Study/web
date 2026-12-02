import { describe, expect, it } from "vitest";
import type { ThinkingEvent } from "@/services/open-design.service";
import { applyThinkingEvent, finalizeThinking } from "./thinking";

const ev = (over: Partial<ThinkingEvent>): ThinkingEvent => ({
  run_id: "r",
  event_id: "r:evt",
  sequence: 1,
  phase: "planning",
  event_type: "status",
  status: "running",
  timestamp: "",
  ...over,
});

describe("thinking timeline", () => {
  it("nối delta suy nghĩ và cập nhật trạng thái tool theo event_id", () => {
    let steps = applyThinkingEvent(
      [],
      ev({ event_id: "r:reasoning:0", event_type: "reasoning", delta: "Xem " })
    );
    steps = applyThinkingEvent(
      steps,
      ev({ event_id: "r:reasoning:0", event_type: "reasoning", delta: "bài giảng" })
    );
    steps = applyThinkingEvent(
      steps,
      ev({ event_id: "r:tool:1", event_type: "tool", tool: "read_lesson", title: "Đọc bài giảng" })
    );
    steps = applyThinkingEvent(
      steps,
      ev({ event_id: "r:tool:1", event_type: "tool", status: "completed", detail: "Toán 7" })
    );
    steps = applyThinkingEvent(steps, ev({ event_type: "done", status: "completed" }));
    expect(steps).toHaveLength(2);
    expect(steps[0].text).toBe("Xem bài giảng");
    expect(steps[1]).toMatchObject({
      status: "completed",
      title: "Đọc bài giảng",
      detail: "Toán 7",
    });
  });

  it("không có socket thì dựng timeline từ HTTP và gắn phần suy nghĩ", () => {
    const steps = finalizeThinking(
      [],
      [ev({ event_id: "r:tool:1", event_type: "tool", status: "running", title: "Đọc bài" })],
      "Suy nghĩ đầy đủ"
    );
    expect(steps[0]).toMatchObject({ event_type: "reasoning", text: "Suy nghĩ đầy đủ" });
    expect(steps[1].status).toBe("completed");
  });
});
