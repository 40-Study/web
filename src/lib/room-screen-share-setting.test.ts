import { describe, expect, it } from "vitest";
import { parseStudentScreenShareEnabled } from "./room-screen-share-setting";

describe("parseStudentScreenShareEnabled", () => {
  it("chỉ khoá is_screen_share_enabled=false mới là tắt", () => {
    expect(parseStudentScreenShareEnabled('{"is_screen_share_enabled":false,"whiteboard_locked":true}')).toBe(false);
    expect(parseStudentScreenShareEnabled('{"is_screen_share_enabled":true}')).toBe(true);
  });

  it("metadata trống, thiếu khoá hoặc hỏng thì coi là bật (backend mới là nơi chặn thật)", () => {
    for (const metadata of [undefined, null, "", "{}", '{"ai_notes":"on"}', "không phải JSON", "null", '{"is_screen_share_enabled":"false"}']) {
      expect(parseStudentScreenShareEnabled(metadata)).toBe(true);
    }
  });
});
