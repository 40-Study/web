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
    { id: "think-1", kind: "thinking", phase: "context", status: "completed", title: "Chuẩn bị ngữ cảnh", latencyMs: 2000 },
    { id: "tool:c1", kind: "tool", phase: "tool", status: "completed", title: "Giao cho Trợ giảng lập trình", tool: "tutor_agent", callId: "c1", latencyMs: 650 },
    { id: "tool:c2", kind: "tool", phase: "tool", status: "completed", title: "Tìm khoá học", tool: "search_courses", callId: "c2", latencyMs: 300 },
    {
      id: "todo:",
      kind: "todo",
      phase: "planning",
      status: "completed",
      title: "Kế hoạch thực hiện",
      todos: [{ id: "1", content: "Nêu cú pháp vòng lặp for", status: "completed" }],
    },
  ];

  it("khi đang chạy chỉ pha hiện tại mở, pha trước tự thu gọn", () => {
    render(
      <AiThinkingProcess
        steps={[
          sampleSteps[0],
          sampleSteps[1],
          { id: "tool:c3", kind: "tool", phase: "tool", status: "running", title: "Tra cứu lịch", tool: "get_my_schedule", callId: "c3" },
        ]}
        running
        status="streaming"
        startedAt={Date.now() - 1500}
      />
    );
    const reasoning = screen.getByRole("button", { name: /Đã suy luận trong 2,0 giây/ });
    const sources = screen.getByRole("button", { name: /Đang kiểm tra nguồn dữ liệu/ });
    expect(reasoning.getAttribute("aria-expanded")).toBe("false");
    expect(sources.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Tra cứu lịch của bạn")).toBeTruthy();
    expect(screen.queryByText("Chuẩn bị ngữ cảnh")).toBeNull();
  });

  it("khi trả lời xong mọi pha thu gọn; bấm từng pha để xem lại các bước", () => {
    render(<AiThinkingProcess steps={sampleSteps} running={false} status="done" durationMs={3400} hasAnswer />);
    const sources = screen.getByRole("button", { name: "Đã kiểm tra 1 nguồn dữ liệu" });
    const plan = screen.getByRole("button", { name: /Kế hoạch thực hiện · 1\/1 việc/ });
    expect(sources.getAttribute("aria-expanded")).toBe("false");
    expect(plan.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Giao cho Trợ giảng lập trình")).toBeNull();

    fireEvent.click(sources);
    expect(sources.getAttribute("aria-expanded")).toBe("true");
    // Cuộc gọi trợ lý con không tính vào số nguồn nhưng vẫn hiện trong danh sách bước.
    expect(screen.getByText("Giao cho Trợ giảng lập trình")).toBeTruthy();
    // Tên kỹ thuật của công cụ không được hiện ra giao diện.
    expect(screen.queryByText("tutor_agent")).toBeNull();
    expect(plan.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(sources);
    expect(sources.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(plan);
    expect(screen.getByText("Nêu cú pháp vòng lặp for")).toBeTruthy();
  });

  it("đang chờ mô hình mà không có bước nào chạy: vẫn có dòng Đang suy luận…", () => {
    render(<AiThinkingProcess steps={[sampleSteps[0], sampleSteps[1]]} running status="streaming" startedAt={Date.now()} />);
    expect(screen.getByText("Đang suy luận…")).toBeTruthy();
    // Chỉ có một lần giao việc cho trợ lý con (không phải đọc dữ liệu): không tính là nguồn dữ liệu.
    expect(screen.getByRole("button", { name: "Đã giao cho trợ lý chuyên trách" })).toBeTruthy();
  });

  it("chưa có bước nào từ backend: chỉ hiện đang suy luận rồi đã suy luận theo giờ client", () => {
    const { rerender } = render(<AiThinkingProcess steps={[]} running status="streaming" startedAt={Date.now()} />);
    expect(screen.getByText("Đang suy luận…")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<AiThinkingProcess steps={[]} running={false} status="done" durationMs={4200} hasAnswer />);
    expect(screen.getByText("Đã suy luận trong 4,2 giây")).toBeTruthy();
    rerender(<AiThinkingProcess steps={[]} running={false} status="done" hasAnswer />);
    expect(screen.queryByTestId("ai-thinking-process")).toBeNull();
  });

  it("một bước công cụ lỗi nhưng câu trả lời vẫn xong: không báo 'Dừng lại'", () => {
    const steps: ChatThinkingStep[] = [
      { id: "tool:c1", kind: "tool", status: "failed", title: "Tìm khoá học phù hợp", tool: "search_courses", callId: "c1" },
      { id: "think-2", kind: "thinking", status: "completed", title: "Soạn câu trả lời", latencyMs: 2400 },
    ];
    const { unmount } = render(<AiThinkingProcess steps={steps} running={false} status="done" durationMs={2400} hasAnswer />);
    expect(screen.queryByText("Dừng lại khi đang xử lý")).toBeNull();
    expect(screen.getByRole("button", { name: /Đã suy luận trong/ })).toBeTruthy();
    unmount();

    render(<AiThinkingProcess steps={steps} running={false} status="error" durationMs={2400} />);
    expect(screen.getByText("Dừng lại khi đang xử lý")).toBeTruthy();
  });

  it("bước lặp liền nhau hiện một dòng kèm ×N; nhãn suy luận dùng thời gian cả lượt khi có nhiều pha", () => {
    const steps: ChatThinkingStep[] = [
      { id: "t1", kind: "tool", status: "completed", title: "Tìm khoá học phù hợp", tool: "search_courses" },
      { id: "a", kind: "thinking", phase: "drafting", status: "completed", title: "Tổng hợp kết quả và suy luận tiếp" },
      { id: "b", kind: "thinking", phase: "drafting", status: "completed", title: "Tổng hợp kết quả và suy luận tiếp" },
    ];
    render(<AiThinkingProcess steps={steps} running={false} status="done" durationMs={4200} />);
    expect(screen.getByRole("button", { name: /Đã soạn nội dung/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Đã soạn nội dung/ }));
    expect(screen.getAllByText("Tổng hợp kết quả và suy luận tiếp")).toHaveLength(1);
    expect(screen.getByText("×2")).toBeTruthy();
  });

  it("lịch sử khôi phục không biết thời gian: nhãn không kèm số giây", () => {
    const steps: ChatThinkingStep[] = [{ id: "a", kind: "thinking", phase: "context", status: "completed", title: "Chuẩn bị ngữ cảnh" }];
    render(<AiThinkingProcess steps={steps} running={false} status="done" />);
    expect(screen.getByRole("button", { name: "Đã suy luận" })).toBeTruthy();
  });
});
