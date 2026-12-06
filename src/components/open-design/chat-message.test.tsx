import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StudioChatMessage } from "./chat-message";

const base = { id: "m", files: [], skills: [] };

describe("StudioChatMessage", () => {
  it("tin nhắn của giáo viên là viên thuốc xám căn phải", () => {
    render(<StudioChatMessage message={{ ...base, role: "user", text: "có bao nhiêu học sinh" }} onOpen={() => {}} />);
    const pill = screen.getByText("có bao nhiêu học sinh");
    expect(pill.className).toContain("bg-muted");
    expect(pill.className).toContain("rounded-3xl");
  });

  it("câu trả lời AI là chữ trên nền trang: không avatar/tên trợ lý, trích dẫn là khối xám bo tròn, có nút sao chép", () => {
    const { container } = render(
      <StudioChatMessage
        message={{ ...base, role: "assistant", text: "Tổng cộng **75** học sinh\n\n> Lưu ý nhỏ", hasArtifact: false }}
        onOpen={() => {}}
      />
    );
    expect(screen.queryByText("ForteX AI")).toBeNull();
    expect(container.querySelector("blockquote")?.closest("div")?.className).toContain("[&_blockquote]:bg-muted");
    expect(screen.getByRole("button", { name: "Sao chép câu trả lời" })).toBeTruthy();
  });

  it("lượt đã xong có một dòng tóm tắt suy luận, bấm mở các bước", () => {
    render(
      <StudioChatMessage
        message={{
          ...base,
          role: "assistant",
          text: "Xong",
          durationMs: 25000,
          steps: [
            { event_id: "s1", phase: "context", event_type: "tool", status: "completed", title: "Đọc dữ liệu", tool: "x", output: "ok" },
          ],
        }}
        onOpen={() => {}}
      />
    );
    const line = screen.getByRole("button", { name: /Đã kiểm tra 1 nguồn dữ liệu/ });
    expect(line.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(line);
    expect(screen.getByText("Đọc dữ liệu")).toBeTruthy();
  });
});
