/** G27: thông báo con vắng/muộn/thành tích (contract C1: reference_type "user", reference_id = id con, `data` tuỳ chọn). */
import { describe, expect, it } from "vitest";
import { CHILD_NOTIFICATION_LABEL, childNotificationHref, isChildNotificationType } from "./child-notification";

describe("child-notification", () => {
  it("nhận đúng ba type mới, type khác thì không", () => {
    expect(isChildNotificationType("child_absent")).toBe(true);
    expect(isChildNotificationType("child_late")).toBe(true);
    expect(isChildNotificationType("child_achievement")).toBe(true);
    expect(isChildNotificationType("child_distracted")).toBe(true);
    expect(isChildNotificationType("achievement")).toBe(false);
    expect(CHILD_NOTIFICATION_LABEL.child_late).toBe("Con đi học muộn");
  });

  it("ưu tiên data.child_id; vắng/muộn mở tab Điểm danh, thành tích mở trang con", () => {
    expect(
      childNotificationHref({ notification_type: "child_absent", reference_type: "user", reference_id: "x", data: { child_id: "c1" } }),
    ).toBe("/parent/children/c1?tab=attendance");
    expect(childNotificationHref({ notification_type: "child_late", reference_type: "user", reference_id: "c2" })).toBe(
      "/parent/children/c2?tab=attendance",
    );
    expect(childNotificationHref({ notification_type: "child_achievement", reference_type: "user", reference_id: "c1", data: null })).toBe(
      "/parent/children/c1",
    );
  });

  it("mất tập trung (child_distracted) mở tab Phân tích của con", () => {
    expect(
      childNotificationHref({
        notification_type: "child_distracted",
        reference_type: "user",
        reference_id: "c1",
        data: { child_id: "c1", focus_score: 43, tab_switches: 8 },
      }),
    ).toBe("/parent/children/c1?tab=analytics");
    expect(CHILD_NOTIFICATION_LABEL.child_distracted).toBe("Con mất tập trung khi học");
  });

  it("không có id con hợp lệ hoặc type khác thì null", () => {
    expect(childNotificationHref({ notification_type: "child_absent", reference_type: "course", reference_id: "k1" })).toBeNull();
    expect(childNotificationHref({ notification_type: "child_absent", reference_type: "user", reference_id: null })).toBeNull();
    expect(childNotificationHref({ notification_type: "system", reference_type: "user", reference_id: "c1" })).toBeNull();
  });
});
