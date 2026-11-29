import { describe, expect, it } from "vitest";
import { liveRecordingsHref } from "./live-recordings-link";

describe("liveRecordingsHref", () => {
  it("chỉ buổi đã kết thúc có link xem lại", () => {
    expect(liveRecordingsHref({ id: "s1", status: "ended" })).toBe("/rooms/s1/recordings");
    expect(liveRecordingsHref({ id: "s1", status: "live" })).toBeUndefined();
    expect(liveRecordingsHref({ id: "s1", status: "scheduled" })).toBeUndefined();
    expect(liveRecordingsHref({ id: "s1", status: "cancelled" })).toBeUndefined();
  });
});
