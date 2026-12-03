import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AiThinkingProcess } from "./ai-thinking-process";
import { finalizeThinkingSteps, formatThinkingDuration, mergeThinkingStep, type ChatThinkingStep } from "./chat-thinking";

describe("chat-thinking helpers", () => {
  it("hợp nhất thinking, tool_start -> tool_end theo call_id và todo checklist", () => {
    let steps: ChatThinkingStep[] = [];
    steps = mergeThinkingStep(
      steps,
      { id: "think-1", kind: "thinking", phase: "context", status: "running", title: "Chuẩn bị ngữ cảnh" },
      1000
    );
    steps = mergeThinkingStep(
      steps,
      { id: "think-2", kind: "thinking", phase: "planning", status: "running", title: "Lập kế hoạch xử lý" },
      1250
    );
    expect(steps[0].status).toBe("completed");
    expect(steps[0].latencyMs).toBe(250);
    expect(steps[1].status).toBe("running");

    steps = mergeThinkingStep(
      steps,
      { id: "tool:c1", kind: "tool", phase: "tool", status: "running", title: "Giao cho Trợ giảng lập trình", tool: "tutor_agent", call_id: "c1" },
      1300
    );
    steps = mergeThinkingStep(
      steps,
      { id: "tool:c1", kind: "tool", phase: "tool", status: "completed", title: "Giao cho Trợ giảng lập trình", tool: "tutor_agent", call_id: "c1", latency_ms: 420 },
      1720
    );
    expect(steps.filter((s) => s.kind === "tool")).toHaveLength(1);
    expect(steps[2].status).toBe("completed");
    expect(steps[2].latencyMs).toBe(420);

    steps = mergeThinkingStep(
      steps,
      {
        id: "todo:",
        kind: "todo",
        phase: "planning",
        status: "running",
        title: "Kế hoạch thực hiện",
        todos: [
          { id: "1", content: "Giải thích khái niệm", status: "completed" },
          { id: "2", content: "Đưa ví dụ ngắn", status: "in_progress" },
        ],
      },
      1800
    );
    expect(steps[3].kind).toBe("todo");
    expect(steps[3].todos).toHaveLength(2);

    const done = finalizeThinkingSteps(steps, "completed", 2500);
    expect(done.every((s) => s.status === "completed")).toBe(true);
    expect(formatThinkingDuration(3420)).toBe("3,4 giây");
  });
});

describe("AiThinkingProcess", () => {
  const sampleSteps: ChatThinkingStep[] = [
    { id: "think-1", kind: "thinking", phase: "context", status: "completed", title: "Chuẩn bị ngữ cảnh", latencyMs: 45 },
    { id: "tool:c1", kind: "tool", phase: "tool", status: "completed", title: "Giao cho Trợ giảng lập trình", tool: "tutor_agent", callId: "c1", latencyMs: 650 },
    { id: "think-2", kind: "thinking", phase: "drafting", status: "completed", title: "Phân tích ví dụ Python", agent: "tutor", latencyMs: 520 },
    {
      id: "todo:",
      kind: "todo",
      phase: "planning",
      status: "completed",
      title: "Kế hoạch thực hiện",
      todos: [{ id: "1", content: "Nêu cú pháp vòng lặp for", status: "completed" }],
    },
  ];

  it("tự mở khi đang chạy và hiển thị bước đang xử lý", () => {
    render(
      <AiThinkingProcess
        steps={[
          sampleSteps[0],
          { id: "think-live", kind: "thinking", phase: "drafting", status: "running", title: "Phân tích và soạn câu trả lời" },
        ]}
        running
        status="streaming"
        startedAt={Date.now() - 1500}
      />
    );
    const toggle = screen.getByRole("button");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByText("Phân tích và soạn câu trả lời").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Đang chạy…")).toBeTruthy();
  });

  it("tự thu gọn khi đã có câu trả lời và mở xem đầy đủ timeline khi bấm", () => {
    render(
      <AiThinkingProcess
        steps={sampleSteps}
        running={false}
        status="done"
        durationMs={3400}
        hasAnswer
      />
    );
    const toggle = screen.getByRole("button");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.textContent).toContain("Đã suy nghĩ trong 3,4 giây");
    expect(toggle.textContent).toContain("4 bước · 1 công cụ");

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Giao cho Trợ giảng lập trình")).toBeTruthy();
    // Tên kỹ thuật của công cụ không được hiện ra giao diện.
    expect(screen.queryByText("tutor_agent")).toBeNull();
    expect(screen.getByText("Trợ giảng")).toBeTruthy();
    expect(screen.getByText("Nêu cú pháp vòng lặp for")).toBeTruthy();
  });

  it("một bước công cụ lỗi nhưng câu trả lời vẫn xong: tóm tắt là 'Đã suy nghĩ', không báo 'Dừng lại'", () => {
    const steps = [
      { id: "tool:c1", kind: "tool", status: "failed", title: "Tìm khoá học phù hợp", tool: "search_courses", callId: "c1" },
      { id: "think-2", kind: "thinking", status: "completed", title: "Soạn câu trả lời" },
    ];
    const { unmount } = render(<AiThinkingProcess steps={steps} running={false} status="done" durationMs={2400} hasAnswer />);
    expect(screen.queryByText("Dừng lại khi đang xử lý")).toBeNull();
    expect(screen.getByText(/Đã suy nghĩ trong/)).toBeTruthy();
    unmount();

    render(<AiThinkingProcess steps={steps} running={false} status="error" durationMs={2400} />);
    expect(screen.getByText("Dừng lại khi đang xử lý")).toBeTruthy();
  });
});
