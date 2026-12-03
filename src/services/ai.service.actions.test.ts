import { describe, expect, it } from "vitest";
import { parseAiChatActions } from "./ai.service";

describe("parseAiChatActions (giảng viên)", () => {
  it("nhận các loại thẻ của giảng viên và giữ ghi chú/người nhận", () => {
    const out = parseAiChatActions([
      { kind: "message_student", target_id: "s1", label: "Nhắn An", text: "Chào em", recipient_user_id: "s1" },
      { kind: "approve_absence_request", target_id: "r1", label: "Duyệt", text: "Ok" },
      { kind: "reject_absence_request", target_id: "r1", label: "Từ chối" },
      { kind: "open_class", target_id: "c1", label: "Mở lớp", href: "/teacher/classes/c1" },
      { kind: "open_grading", target_id: "a1", label: "Chấm bài", href: "/teacher/assignments/a1/submissions" },
      { kind: "open_absence_requests", target_id: "r1", label: "Xem đơn", href: "/teacher/absence-requests" },
    ]);
    expect(out.map((a) => a.kind)).toEqual([
      "message_student", "approve_absence_request", "reject_absence_request", "open_class", "open_grading", "open_absence_requests",
    ]);
    expect(out[1].text).toBe("Ok");
  });

  it("thẻ open_* không có đường dẫn nội bộ hợp lệ bị bỏ; thẻ lạ bị bỏ", () => {
    expect(
      parseAiChatActions([
        { kind: "open_class", target_id: "c1", label: "x" },
        { kind: "open_grading", target_id: "a1", label: "x", href: "https://evil.example/x" },
        { kind: "delete_class", target_id: "c1", label: "x" },
      ])
    ).toEqual([]);
  });
});
