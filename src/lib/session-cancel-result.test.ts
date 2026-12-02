import { describe, expect, it } from "vitest";
import { describeCancelResult } from "@/lib/session-cancel-result";
import type { ClassSession } from "@/services/session.service";

const makeup = { id: "m", class_id: "c", date: "2026-12-24T00:00:00Z", start_time: "18:00", end_time: "20:00", status: "scheduled", lesson_title: "Bài 4" } as ClassSession;

describe("describeCancelResult", () => {
  it("describes shifted lessons and the make-up session", () => {
    expect(describeCancelResult({ cancelled_session_id: "x", shifted_sessions: 2, makeup_session: makeup })).toBe(
      "Bài học đã lùi sang buổi kế tiếp (2 buổi đổi bài). Đã thêm buổi bù 24/12/2026 18:00 (Bài 4).",
    );
  });

  it("says nothing for a session without a lesson or an old backend", () => {
    expect(describeCancelResult({ cancelled_session_id: "x", shifted_sessions: 0 })).toBeUndefined();
    expect(describeCancelResult(undefined)).toBeUndefined();
  });
});
