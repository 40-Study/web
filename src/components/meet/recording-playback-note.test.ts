import { describe, expect, it } from "vitest";
import { recordingPlaybackNote } from "./recording-playback-note";
import type { LivestreamRecording } from "@/services/livestream-recording.service";

const r = (over: Partial<LivestreamRecording>): LivestreamRecording => ({
  id: "x", status: "completed", started_at: "2026-10-09T01:55:00Z", ended_at: null, duration_seconds: 60, playback_url: "https://a/b.mp4",
  ...over,
});

describe("recordingPlaybackNote", () => {
  it("có file trên hệ thống: nói hạn 1 giờ; chỉ link ngoài: 'Bản ghi phát từ link gốc.'; chưa có bản xong: không ghi gì", () => {
    expect(recordingPlaybackNote([r({ source: "external" }), r({ source: "hosted" })])).toContain("hạn 1 giờ");
    expect(recordingPlaybackNote([r({})])).toContain("hạn 1 giờ");
    expect(recordingPlaybackNote([r({ source: "external" })])).toBe("Bản ghi phát từ link gốc.");
    expect(recordingPlaybackNote([r({ status: "active", source: "hosted" })])).toBeNull();
    expect(recordingPlaybackNote([])).toBeNull();
    expect(recordingPlaybackNote(undefined)).toBeNull();
  });
});
