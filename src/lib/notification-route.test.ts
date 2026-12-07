/** Điều hướng thông báo bạn bè/nhóm theo bảng "Web điều hướng" của contract §1. */
import { describe, expect, it } from "vitest";
import { getNotificationHref, isFriendNotification } from "./notification-route";

describe("getNotificationHref", () => {
  it("friend_request -> /friends?tab=requests", () => {
    expect(getNotificationHref({ notification_type: "friend_request", reference_type: "friendship", reference_id: "f1" })).toBe(
      "/friends?tab=requests"
    );
  });

  it("friend_accepted -> hồ sơ người vừa chấp nhận (reference_id)", () => {
    expect(getNotificationHref({ notification_type: "friend_accepted", reference_type: "user", reference_id: "u9" })).toBe(
      "/profile/u9"
    );
  });

  it("friend_accepted thiếu reference_id: không dựng đường dẫn hỏng", () => {
    expect(getNotificationHref({ notification_type: "friend_accepted", reference_type: "user", reference_id: null })).toBeNull();
  });

  it("group_added -> /groups (payload không có slug)", () => {
    expect(getNotificationHref({ notification_type: "group_added", reference_type: "group", reference_id: "g1" })).toBe("/groups");
  });

  it("course_review (duyệt/từ chối khoá) -> trang quản lý khoá của giảng viên, KHÔNG phải /courses công khai", () => {
    expect(
      getNotificationHref({ notification_type: "course_update", reference_type: "course_review", reference_id: "c7" })
    ).toBe("/teacher/courses/c7");
  });

  it("course_review thiếu reference_id: không dựng đường dẫn hỏng", () => {
    expect(
      getNotificationHref({ notification_type: "course_update", reference_type: "course_review", reference_id: null })
    ).toBeNull();
  });

  it("loại thông báo khác: null để nơi gọi giữ cách xử lý cũ", () => {
    for (const t of ["course_update", "achievement", "system"]) {
      expect(getNotificationHref({ notification_type: t, reference_type: "course", reference_id: "c1" })).toBeNull();
    }
  });
});

describe("isFriendNotification", () => {
  it("chỉ friend_request và friend_accepted làm đổi dữ liệu bạn bè", () => {
    expect(isFriendNotification("friend_request")).toBe(true);
    expect(isFriendNotification("friend_accepted")).toBe(true);
    expect(isFriendNotification("group_added")).toBe(false);
    expect(isFriendNotification("system")).toBe(false);
  });
});

it("nhắc học của học viên: giảng viên đang dùng vai giảng viên không bị đưa tới /schedule (guard sẽ đá lại)", () => {
 const n = { notification_type: "lesson_reminder", reference_type: "student_schedule" };
 expect(getNotificationHref(n, "TEACHER")).toBe("/teacher/schedule");
 expect(getNotificationHref(n, "STUDENT")).toBe("/schedule");
});

it("nhắc học mở đúng lịch và không cho phụ huynh link vào phòng", () => {
 expect(getNotificationHref({ notification_type: "lesson_reminder", reference_type: "child_schedule", reference_id: "child-1" })).toBe("/parent/children/child-1?tab=schedule");
 expect(getNotificationHref({ notification_type: "lesson_reminder", reference_type: "teacher_schedule" })).toBe("/teacher/schedule");
 expect(getNotificationHref({ notification_type: "lesson_reminder", reference_type: "student_schedule" })).toBe("/schedule");
 expect(getNotificationHref({ notification_type: "lesson_reminder", reference_type: "livestream", reference_id: "session-1" })).toBe("/rooms/session-1");
});

it("thông báo về phòng live (vd. 'phòng đã mở', bất kể loại) mở thẳng /rooms/:id; thiếu id thì không có đích", () => {
 expect(getNotificationHref({ notification_type: "room_opened", reference_type: "livestream", reference_id: "room-1" })).toBe("/rooms/room-1");
 expect(getNotificationHref({ notification_type: "room_opened", reference_type: "livestream", reference_id: "room-1" }, "TEACHER")).toBe("/rooms/room-1");
 expect(getNotificationHref({ notification_type: "room_opened", reference_type: "livestream" })).toBeNull();
});

describe("getNotificationHref — thông báo của giảng viên (Q4-T12)", () => {
  it("ghi danh mới / đánh giá mới (course_update + course) -> trang khoá của giảng viên", () => {
    expect(
      getNotificationHref({ notification_type: "course_update", reference_type: "course", reference_id: "c1" }, "TEACHER"),
    ).toBe("/teacher/courses/c1");
  });

  it("doanh thu (payment_success) -> ví giảng viên", () => {
    expect(getNotificationHref({ notification_type: "payment_success" }, "TEACHER")).toBe("/teacher/wallet");
  });

  it("người nhiều vai đang dùng vai giảng viên: thông báo phía học viên KHÔNG dẫn về trang khoá của giảng viên", () => {
    for (const type of ["new_lesson", "certificate_earned", "promotion"]) {
      expect(getNotificationHref({ notification_type: type, reference_type: "course", reference_id: "c9" }, "TEACHER")).not.toBe(
        "/teacher/courses/c9",
      );
    }
  });

  // Q5-T10: "Nhắc chuẩn bị bài kiểm tra chương mới" của giảng viên là quiz_reminder + course; trước đây không có đích.
  it("Q5-T10: quiz_reminder của giảng viên mở trang khoá của giảng viên; thiếu reference_id thì không dựng đường dẫn", () => {
    expect(
      getNotificationHref({ notification_type: "quiz_reminder", reference_type: "course", reference_id: "c3" }, "TEACHER"),
    ).toBe("/teacher/courses/c3");
    expect(getNotificationHref({ notification_type: "quiz_reminder", reference_type: "course", reference_id: null }, "TEACHER")).toBeNull();
    // Học viên vẫn không có đích cho cùng loại thông báo.
    expect(getNotificationHref({ notification_type: "quiz_reminder", reference_type: "course", reference_id: "c3" }, "STUDENT")).toBeNull();
  });

  // G27 (contract C1): thông báo phụ huynh về con, reference_type "user" + reference_id = id con, data.child_id ưu tiên.
  it("G27: child_absent/child_late mở tab Điểm danh của con, child_achievement mở trang con", () => {
    expect(
      getNotificationHref({ notification_type: "child_absent", reference_type: "user", reference_id: "c9", data: { child_id: "c1" } }, "PARENT"),
    ).toBe("/parent/children/c1?tab=attendance");
    expect(getNotificationHref({ notification_type: "child_late", reference_type: "user", reference_id: "c2" })).toBe(
      "/parent/children/c2?tab=attendance",
    );
    expect(getNotificationHref({ notification_type: "child_achievement", reference_type: "user", reference_id: "c2" })).toBe(
      "/parent/children/c2",
    );
    expect(getNotificationHref({ notification_type: "child_absent", reference_type: null, reference_id: null })).toBeNull();
  });

  // Backend #164: reference_type "absence_request", reference_id = id đơn (không có id con).
  it("xin phép vắng: GV mở danh sách đơn, phụ huynh về trang Gia đình", () => {
    const ref = { reference_type: "absence_request", reference_id: "r1" };
    expect(getNotificationHref({ notification_type: "absence_request_created", ...ref }, "TEACHER")).toBe("/teacher/absence-requests");
    expect(getNotificationHref({ notification_type: "absence_request_approved", ...ref }, "PARENT")).toBe("/settings/family");
    // Đơn của CHÍNH mình (data.child_id = id người đăng nhập) -> trang Xin nghỉ, không đoán theo vai; con của mình -> tab của con.
    expect(getNotificationHref({ notification_type: "absence_request_approved", ...ref, data: { child_id: "c1" } }, "STUDENT", "c1")).toBe("/my-absence-requests");
    expect(getNotificationHref({ notification_type: "absence_request_approved", ...ref, data: { child_id: "c1" } }, "PARENT", "c1")).toBe("/my-absence-requests");
    expect(getNotificationHref({ notification_type: "absence_request_approved", ...ref, data: { child_id: "c1" } }, "STUDENT", "p1")).toBe("/parent/children/c1?tab=absence");
    expect(getNotificationHref({ notification_type: "absence_request_rejected", ...ref }, "STUDENT")).toBe("/my-absence-requests");
    expect(getNotificationHref({ notification_type: "child_absence_requested", ...ref, data: { child_id: "c1" } }, "PARENT")).toBe("/parent/children/c1?tab=absence");
    expect(getNotificationHref({ notification_type: "absence_request_rejected", ...ref }, "PARENT")).toBe("/settings/family");
    expect(
      getNotificationHref({ notification_type: "absence_request_approved", ...ref, data: { child_id: "c1" } }, "PARENT"),
    ).toBe("/parent/children/c1?tab=absence");
  });

  it("thanh toán chuyển khoản vừa xác nhận: đơn -> /orders (phụ huynh -> Gia đình), mua xu -> /coins, kể cả vai giảng viên", () => {
    const order = { notification_type: "payment_success", reference_type: "order", reference_id: "o1" };
    expect(getNotificationHref(order, "STUDENT")).toBe("/orders");
    expect(getNotificationHref(order, "TEACHER")).toBe("/orders");
    expect(getNotificationHref(order, "PARENT")).toBe("/settings/family");
    expect(getNotificationHref({ notification_type: "payment_success", reference_type: "coin_purchase", reference_id: "c1" }, "STUDENT")).toBe("/coins");
  });

  it("vai khác giữ cách cũ", () => {
    expect(getNotificationHref({ notification_type: "payment_success" }, "STUDENT")).toBeNull();
    expect(getNotificationHref({ notification_type: "course_update", reference_type: "course", reference_id: "c1" })).toBeNull();
  });

  it("bài tập / điểm: xin gia hạn -> tab Gia hạn của bài, công bố -> Bài tập của tôi, có điểm -> Điểm của tôi, phụ huynh -> tab Điểm số của con", () => {
    expect(
      getNotificationHref({ notification_type: "assignment_extension_requested", reference_type: "extension_request", reference_id: "r1", data: { assignment_id: "a1" } }, "TEACHER"),
    ).toBe("/teacher/assignments/a1?tab=extensions");
    expect(getNotificationHref({ notification_type: "assignment_extension_requested", reference_type: "extension_request", reference_id: "r1" }, "TEACHER")).toBeNull();
    expect(getNotificationHref({ notification_type: "assignment_published", reference_type: "assignment", reference_id: "a1" }, "STUDENT")).toBe("/my-assignments");
    expect(getNotificationHref({ notification_type: "grade_published", reference_type: "grade", reference_id: "g1" }, "STUDENT")).toBe("/my-grades");
    expect(getNotificationHref({ notification_type: "child_grade_published", reference_type: "user", reference_id: "c1", data: { child_id: "c1" } }, "PARENT")).toBe(
      "/parent/children/c1?tab=grades",
    );
    expect(getNotificationHref({ notification_type: "child_grade_published" }, "PARENT")).toBe("/settings/family");
  });
});

describe("nhận xét sau buổi học", () => {
  it("học viên bấm session_evaluated -> /my-evaluations mở sẵn nhận xét", () => {
    const n = { notification_type: "session_evaluated", reference_type: "session_evaluation", reference_id: "e1" };
    expect(getNotificationHref(n, "STUDENT")).toBe("/my-evaluations?evaluation=e1");
    expect(getNotificationHref({ ...n, reference_id: null }, "STUDENT")).toBe("/my-evaluations");
  });

  it("phụ huynh bấm child_session_evaluated -> tab Nhận xét buổi học của con (data.child_id)", () => {
    const n = { notification_type: "child_session_evaluated", reference_type: "session_evaluation", reference_id: "e1", data: { child_id: "c9" } };
    expect(getNotificationHref(n, "PARENT")).toBe("/parent/children/c9?tab=evaluations&evaluation=e1");
    expect(getNotificationHref({ ...n, data: null }, "PARENT")).toBe("/settings/family");
  });
});
