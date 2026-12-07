import { describe, expect, it } from "vitest";
import { mcpToolLabel } from "./mcp-activity-dialog";

describe("mcpToolLabel", () => {
  it("phân biệt lần chuẩn bị và lần thực hiện thao tác", () => {
    expect(mcpToolLabel("send_message")).toBe("Chuẩn bị gửi tin nhắn");
    expect(mcpToolLabel("confirm_action:send_message")).toBe("Đã gửi tin nhắn");
    expect(mcpToolLabel("confirm_action:tool_moi")).toBe("Đã thực hiện tool_moi");
    expect(mcpToolLabel("get_child_grades")).toBe("Xem điểm của con");
    expect(mcpToolLabel("la")).toBe("la");
  });
});
