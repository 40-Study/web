import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AiThinkingSummary, thinkingSummaryLabel } from "./ai-thinking-summary";
import { phasesFromStudioSteps } from "./thinking-phases";
import type { ThinkingStep } from "@/lib/open-design/project";

const tool: ThinkingStep = {
  event_id: "t1",
  phase: "context",
  event_type: "tool",
  status: "completed",
  title: "Đọc số liệu ghi danh",
  tool: "teacher_analytics",
  output: "3 khoá",
  latency_ms: 4000,
};
const reasoning: ThinkingStep = {
  event_id: "r1",
  phase: "planning",
  event_type: "reasoning",
  status: "completed",
  title: "Tổng hợp",
  text: "Cộng số học sinh theo khoá.",
  latency_ms: 21000,
};

describe("thinkingSummaryLabel", () => {
  it("nối các pha thành một dòng: suy luận trước, các nhãn sau bỏ chữ Đã và viết thường", () => {
    const phases = phasesFromStudioSteps([tool, reasoning]);
    expect(thinkingSummaryLabel(phases)).toBe("Đã suy luận trong 21,0 giây · kiểm tra 1 nguồn dữ liệu");
  });

  it("chỉ có một pha thì giữ nguyên nhãn; không có pha thì rỗng", () => {
    expect(thinkingSummaryLabel(phasesFromStudioSteps([tool]))).toBe("Đã kiểm tra 1 nguồn dữ liệu");
    expect(thinkingSummaryLabel([])).toBe("");
  });
});

describe("AiThinkingSummary", () => {
  it("thu gọn mặc định, bấm mở danh sách bước của mọi pha", () => {
    render(<AiThinkingSummary phases={phasesFromStudioSteps([tool, reasoning])} />);
    const toggle = screen.getByRole("button", { name: /Đã suy luận trong 21,0 giây/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Đọc số liệu ghi danh")).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Đọc số liệu ghi danh")).toBeTruthy();
  });

  it("không có pha nào thì không vẽ gì", () => {
    const { container } = render(<AiThinkingSummary phases={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
