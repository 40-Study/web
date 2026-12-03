import { describe, expect, it } from "vitest";
import { GENERIC_TOOL_LABEL, mergeThinkingStep, stepDisplayTitle, type ChatThinkingEvent } from "./chat-thinking";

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

describe("stepDisplayTitle", () => {
  it("công cụ nền tảng có nhãn tiếng Việt riêng, kể cả khi backend gửi tiêu đề lẫn tên kỹ thuật", () => {
    expect(stepDisplayTitle({ kind: "tool", tool: "get_child_grades", title: "Dùng công cụ get_child_grades" })).toBe(
      "Tra cứu điểm số của con"
    );
    expect(stepDisplayTitle({ kind: "tool", tool: "search_courses", title: "" })).toBe("Tìm khoá học phù hợp");
  });

  it("giữ tiêu đề thân thiện backend đã gửi cho công cụ nó biết", () => {
    expect(stepDisplayTitle({ kind: "tool", tool: "tutor_agent", title: "Giao cho Trợ giảng lập trình" })).toBe(
      "Giao cho Trợ giảng lập trình"
    );
  });

  it("công cụ lạ: không bao giờ lộ tên kỹ thuật", () => {
    for (const step of [
      { kind: "tool", tool: "brand_new_tool", title: "Dùng công cụ brand_new_tool" },
      { kind: "tool", tool: "brand_new_tool", title: "" },
      { kind: "tool", tool: undefined, title: "Dùng công cụ mcp.lookup_user" },
      { kind: "tool", tool: "x", title: "fetch_internal_report" },
    ]) {
      const shown = stepDisplayTitle(step);
      expect(shown).toBe(GENERIC_TOOL_LABEL);
      expect(shown).not.toMatch(/_/);
    }
  });

  it("bước không phải công cụ giữ nguyên tiêu đề", () => {
    expect(stepDisplayTitle({ kind: "thinking", title: "Đang phân tích câu hỏi" })).toBe("Đang phân tích câu hỏi");
  });
});
