/** Contract C1: đúng path/body; beacon text/plain JSON tới /api/learning-sessions/:id/events. */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { learningSessionService } from "./learning-session.service";

describe("learningSessionService", () => {
  beforeEach(() => resetMockApi());
  afterEach(() => vi.unstubAllGlobals());

  it("create gửi lesson_id + client_started_at, đọc data.session_id", async () => {
    mockApi.post.mockResolvedValue(envelope({ session_id: "s-1" }));
    await expect(learningSessionService.create("l-1", "2026-11-29T03:00:00.000Z")).resolves.toBe("s-1");
    expect(mockApi.post).toHaveBeenCalledWith("/learning-sessions", {
      lesson_id: "l-1",
      client_started_at: "2026-11-29T03:00:00.000Z",
    });
  });

  it("sendEvents bọc trong { events }", async () => {
    mockApi.post.mockResolvedValue({ data: "" });
    const events = [{ type: "pause" as const, at_ms: 10, position_seconds: 3 }];
    await learningSessionService.sendEvents("s-1", events);
    expect(mockApi.post).toHaveBeenCalledWith("/learning-sessions/s-1/events", { events });
  });

  it("end đọc SessionFeedback từ data", async () => {
    const feedback = { session_id: "s-1", focus_score: null, label: null, active_seconds: 20, suggestions: [], source: "rule_based" };
    mockApi.post.mockResolvedValue(envelope(feedback));
    await expect(learningSessionService.end("s-1")).resolves.toEqual(feedback);
    expect(mockApi.post).toHaveBeenCalledWith("/learning-sessions/s-1/end");
  });

  it("beaconEvents gửi Blob text/plain chứa JSON { events } tới /api/...", async () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", { sendBeacon });
    const ok = learningSessionService.beaconEvents("s-1", [{ type: "tab_hidden", at_ms: 5 }]);
    expect(ok).toBe(true);
    const [url, blob] = sendBeacon.mock.calls[0];
    expect(url).toBe("/api/learning-sessions/s-1/events");
    expect((blob as Blob).type).toContain("text/plain");
    expect(JSON.parse(await (blob as Blob).text())).toEqual({ events: [{ type: "tab_hidden", at_ms: 5 }] });
  });

  it("beaconEvents trả false khi trình duyệt không có sendBeacon", () => {
    vi.stubGlobal("navigator", {});
    expect(learningSessionService.beaconEvents("s-1", [])).toBe(false);
  });

  it("endKeepalive dùng fetch keepalive cùng origin", () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    learningSessionService.endKeepalive("s-1");
    expect(fetchMock).toHaveBeenCalledWith("/api/learning-sessions/s-1/end", {
      method: "POST",
      keepalive: true,
      credentials: "same-origin",
    });
  });
});
