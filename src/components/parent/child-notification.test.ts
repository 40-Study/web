/** G27: thông báo con vắng/muộn/thành tích (contract C1). */
import { describe, expect, it } from "vitest";
import { CHILD_NOTIFICATION_LABEL, childNotificationHref, isChildNotificationType } from "./child-notification";

describe("child-notification", () => {
  it("nhận đúng ba type mới, type khác thì không", () => {
    expect(isChildNotificationType("child_absent")).toBe(true);
    expect(isChildNotificationType("child_late")).toBe(true);
    expect(isChildNotificationType("child_achievement")).toBe(true);
    expect(isChildNotificationType("achievement")).toBe(false);
    expect(CHILD_NOTIFICATION_LABEL.child_late).toBe("Con đi học muộn");
  });

  it("vắng/muộn mở tab Điểm danh của con, thành tích mở trang con; thiếu id con thì null", () => {
    expect(childNotificationHref({ notification_type: "child_absent", reference_id: "c1" })).toBe(
      "/parent/children/c1?tab=attendance",
    );
    expect(childNotificationHref({ notification_type: "child_late", reference_id: "c1" })).toBe(
      "/parent/children/c1?tab=attendance",
    );
    expect(childNotificationHref({ notification_type: "child_achievement", reference_id: "c1" })).toBe(
      "/parent/children/c1",
    );
    expect(childNotificationHref({ notification_type: "child_absent", reference_id: null })).toBeNull();
    expect(childNotificationHref({ notification_type: "system", reference_id: "c1" })).toBeNull();
  });
});
