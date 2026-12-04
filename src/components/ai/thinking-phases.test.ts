import { describe, expect, it } from "vitest";
import type { ThinkingStep } from "@/lib/open-design/project";
import type { ChatThinkingStep } from "./chat-thinking";
import { activePhaseKind, phaseLabel, phasesFromChatSteps, phasesFromStudioSteps } from "./thinking-phases";

const chat = (over: Partial<ChatThinkingStep> & Pick<ChatThinkingStep, "id" | "kind">): ChatThinkingStep => ({
  status: "completed",
  title: "Bước",
  ...over,
});

describe("phasesFromChatSteps", () => {
  it("gom bước thật theo nhóm, giữ thứ tự xuất hiện đầu tiên, không tạo pha rỗng", () => {
    const phases = phasesFromChatSteps([
      chat({ id: "1", kind: "thinking", phase: "context", latencyMs: 1200 }),
      chat({ id: "2", kind: "tool", tool: "get_my_grades", title: "Tra cứu điểm số của bạn" }),
      chat({ id: "3", kind: "thinking", phase: "planning", latencyMs: 800 }),
      chat({ id: "4", kind: "tool", tool: "get_my_schedule", title: "Tra cứu lịch của bạn" }),
    ]);
    expect(phases.map((p) => p.kind)).toEqual(["reasoning", "sources"]);
    expect(phases[0].steps).toHaveLength(2);
    expect(phases[0].durationMs).toBe(2000);
    expect(phases[1].steps).toHaveLength(2);
  });

  it("không lộ tên công cụ: bước công cụ lạ dùng câu chung", () => {
    const [phase] = phasesFromChatSteps([
      chat({ id: "1", kind: "tool", tool: "mcp.secret_lookup", title: "Dùng công cụ mcp.secret_lookup" }),
    ]);
    expect(phase.steps[0].title).toBe("Tra cứu thông tin");
  });

  it("bước lỗi nối vào pha đang có trước đó thay vì mở pha mới", () => {
    const phases = phasesFromChatSteps([
      chat({ id: "1", kind: "tool", tool: "get_my_grades" }),
      chat({ id: "2", kind: "error", status: "failed", title: "Công cụ lỗi" }),
    ]);
    expect(phases).toHaveLength(1);
    expect(phases[0].steps.map((s) => s.icon)).toEqual(["tool", "error"]);
  });
});

describe("phasesFromStudioSteps", () => {
  const studio = (over: Partial<ThinkingStep> & Pick<ThinkingStep, "event_id">): ThinkingStep =>
    ({ status: "completed", title: "Bước", ...over }) as ThinkingStep;

  it("suy nghĩ, đọc ngữ cảnh, soạn nội dung và kiểm tra bản nháp thành các pha riêng", () => {
    const phases = phasesFromStudioSteps([
      studio({ event_id: "a", event_type: "reasoning", text: "Cần 8 slide" }),
      studio({ event_id: "b", event_type: "tool", tool: "read_lesson", title: "Đọc bài giảng" }),
      studio({ event_id: "c", event_type: "tool", tool: "submit_artifact", title: "Kiểm tra bản nháp" }),
      studio({ event_id: "d", event_type: "artifact", title: "Đã có bản nháp" }),
    ]);
    expect(phases.map((p) => p.kind)).toEqual(["reasoning", "sources", "verify", "draft"]);
    expect(phases[0].steps[0].reasoningText).toBe("Cần 8 slide");
  });
});

describe("phaseLabel", () => {
  const [reasoning] = phasesFromChatSteps([chat({ id: "1", kind: "thinking", phase: "context", latencyMs: 2000 })]);
  const [running] = phasesFromChatSteps([chat({ id: "1", kind: "tool", tool: "get_my_grades", status: "running" })]);

  it("nhãn theo trạng thái và thời lượng", () => {
    expect(phaseLabel(reasoning)).toBe("Đã suy luận trong 2,0 giây");
    expect(phaseLabel(running)).toBe("Đang kiểm tra nguồn dữ liệu…");
  });

  it("thời gian cả lượt chỉ gán cho pha suy luận khi đó là pha duy nhất", () => {
    const [bare] = phasesFromChatSteps([chat({ id: "1", kind: "thinking", phase: "context" })]);
    expect(phaseLabel(bare, { fallbackMs: 3500, onlyPhase: true })).toBe("Đã suy luận trong 3,5 giây");
    expect(phaseLabel(bare, { fallbackMs: 3500, onlyPhase: false })).toBe("Đã suy luận");
  });

  it("pha đang mở khi chạy là pha có bước đang chạy gần nhất", () => {
    const phases = phasesFromChatSteps([
      chat({ id: "1", kind: "tool", tool: "get_my_grades", status: "running" }),
      chat({ id: "2", kind: "thinking", phase: "context", status: "completed" }),
    ]);
    expect(activePhaseKind(phases)).toBe("sources");
  });
});
