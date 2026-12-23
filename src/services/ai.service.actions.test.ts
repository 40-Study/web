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

  it("create_personal_event không có đích: nhận với target_id rỗng; các loại khác thiếu đích vẫn bị bỏ", () => {
    const out = parseAiChatActions([
      { kind: "create_personal_event", target_id: "", label: "Thêm vào lịch", href: "/schedule", payload: { title: "Họp", start_time: "2026-12-11T15:00:00+07:00", end_time: "2026-12-11T16:00:00+07:00", is_all_day: false } },
      { kind: "create_personal_event", label: "thiếu trường target_id" },
      { kind: "cancel_class_session", target_id: "", label: "x" },
      { kind: "message_parent", target_id: "  ", label: "x" },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe("create_personal_event");
    expect(out[0].target_id).toBe("");
    expect(out[0].payload?.title).toBe("Họp");
  });

  it("nhận thẻ start_class_now kèm payload", () => {
    const out = parseAiChatActions([
      { kind: "start_class_now", target_id: "c1", label: "Dạy ngay lớp X (60 phút)", payload: { class_id: "c1", duration_minutes: 60 } },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].payload).toEqual({ class_id: "c1", duration_minutes: 60 });
  });

  it("nhận thẻ create_live_assignment kèm payload hiển thị (mã bản nháp ở target_id)", () => {
    const out = parseAiChatActions([
      {
        kind: "create_live_assignment",
        target_id: "draft-1",
        label: "Giao bài: Tổng hai số",
        payload: { kind: "code", title: "Tổng hai số", session_id: "s1", duration_minutes: 15, tests_total: 5, tests_hidden: 3, questions: 0, languages: "python, cpp", verification: "passed" },
      },
      { kind: "create_live_assignment", target_id: "  ", label: "thiếu bản nháp" },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: "create_live_assignment", target_id: "draft-1" });
    expect(out[0].payload).toMatchObject({ tests_total: 5, tests_hidden: 3, languages: "python, cpp", verification: "passed" });
  });
});
