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

  it("nhận các loại thẻ mới của giảng viên và phụ huynh, kèm payload đã lọc kiểu", () => {
    const out = parseAiChatActions([
      { kind: "message_parent", target_id: "p1", label: "Nhắn phụ huynh An", text: "Mai nghỉ", recipient_user_id: "u1" },
      {
        kind: "create_class_session",
        target_id: "c1",
        label: "Thêm buổi",
        payload: { class_id: "c1", start_at: " 2026-12-14T18:00:00+07:00 ", student_ids: ["a", "b"], bad: { x: 1 }, mixed: ["a", 1], empty: "  ", n: 3, ok: true },
      },
      { kind: "cancel_class_session", target_id: "s1", label: "Huỷ" },
      { kind: "open_tuition", target_id: "k1", label: "Học phí", href: "/parent/children/k1/tuition" },
    ]);
    expect(out.map((a) => a.kind)).toEqual(["message_parent", "create_class_session", "cancel_class_session", "open_tuition"]);
    expect(out[1].payload).toEqual({ class_id: "c1", start_at: "2026-12-14T18:00:00+07:00", student_ids: ["a", "b"], n: 3, ok: true });
    expect(out[2].payload).toBeUndefined();
  });

  it("open_tuition không có đường dẫn nội bộ hợp lệ bị bỏ", () => {
    expect(parseAiChatActions([{ kind: "open_tuition", target_id: "k1", label: "x", href: "//evil.example" }])).toEqual([]);
  });
});
