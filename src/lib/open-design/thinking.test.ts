import { describe, expect, it } from "vitest";
import type { ThinkingEvent } from "@/services/open-design.service";
import { applyThinkingEvent, finalizeThinking, parseThinkingEvent } from "./thinking";
import { newProject, projectStorageKey, saveProjects } from "./project";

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

describe("thinking timeline: dữ liệu sai kiểu từ socket/HTTP bị bỏ, không chặn việc lưu dự án", () => {
  const saveSteps = (steps: ReturnType<typeof finalizeThinking>) => {
    const project = {
      ...newProject("slides"),
      messages: [{ id: "m1", role: "assistant" as const, text: "ok", files: [], skills: [], steps }],
    };
    saveProjects("u1", [project]);
    return JSON.parse(localStorage.getItem(projectStorageKey("u1"))!)[0].messages[0].steps;
  };

  it("status lạ: bỏ sự kiện đó, giữ các bước hợp lệ", () => {
    let steps = applyThinkingEvent([], ev({ event_id: "a", event_type: "tool", title: "Đọc bài" }));
    steps = applyThinkingEvent(steps, { ...ev({ event_id: "b", event_type: "tool" }), status: "queued" });
    expect(steps.map((s) => s.event_id)).toEqual(["a"]);
    expect(parseThinkingEvent({ event_id: "x", status: "queued" })).toBeNull();
  });

  it("thiếu phase: dòng mới bị bỏ; dòng đã có thì giữ phase cũ", () => {
    const { phase: _phase, ...noPhase } = ev({ event_id: "new", event_type: "tool" });
    expect(applyThinkingEvent([], noPhase)).toEqual([]);
    const existing = applyThinkingEvent([], ev({ event_id: "t", event_type: "tool", phase: "research" }));
    const { phase: _p2, ...update } = ev({ event_id: "t", event_type: "tool", status: "completed" });
    expect(applyThinkingEvent(existing, update)[0]).toMatchObject({ phase: "research", status: "completed" });
  });

  it("delta rời (chỉ event_id + delta): nối vào dòng đã có; dòng chưa thấy hoặc delta không phải chuỗi thì bỏ", () => {
    let steps = applyThinkingEvent([], ev({ event_id: "r", event_type: "reasoning", delta: "Xem " }));
    steps = applyThinkingEvent(steps, { event_id: "r", delta: "bài" });
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ text: "Xem bài", phase: "planning", status: "running" });
    expect(applyThinkingEvent(steps, { event_id: "other", delta: "x" })).toBe(steps);
    expect(applyThinkingEvent(steps, { event_id: "r", delta: { text: "y" } })).toBe(steps);
    expect(applyThinkingEvent(steps, null)).toBe(steps);
  });

  it("HTTP steps lẫn phần tử sai và chuỗi quá dài: finalizeThinking chỉ giữ bước hợp lệ và saveProjects không ném", () => {
    const steps = finalizeThinking(
      [],
      [
        ev({ event_id: "ok", event_type: "tool", title: "x".repeat(500), tool: "y".repeat(100) }),
        { event_id: "bad-status", phase: "p", event_type: "tool", status: "queued" },
        { event_id: "no-phase", event_type: "tool", status: "completed" },
        { event_id: "bad-latency", phase: "p", event_type: "tool", status: "completed", latency_ms: "12" },
        "not-an-object",
      ],
      ""
    );
    expect(steps.map((s) => s.event_id)).toEqual(["ok"]);
    expect(steps[0].title).toHaveLength(300);
    expect(saveSteps(steps)).toHaveLength(1);
  });

  it("HTTP steps không phải mảng: coi như rỗng", () => {
    expect(finalizeThinking([], { steps: "?" }, "")).toEqual([]);
  });
});
