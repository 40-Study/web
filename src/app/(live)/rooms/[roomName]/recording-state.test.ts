import { describe, expect, it } from "vitest";
import type { LivestreamRecording } from "@/services/livestream-recording.service";
import {
  deriveRecordingUiState,
  RECORDING_ACTIVE_POLL_MS,
  RECORDING_IDLE_REFRESH_MS,
  recordingPollInterval,
} from "./recording-state";

const rec = (id: string, status: LivestreamRecording["status"]): LivestreamRecording => ({
  id,
  status,
  started_at: "2026-11-29T10:00:00Z",
  ended_at: null,
  duration_seconds: null,
  playback_url: null,
});

const base = { latest: undefined, pending: null, stoppingId: null, lastAction: null } as const;

describe("deriveRecordingUiState", () => {
  it("request đang bay quyết định trạng thái", () => {
    expect(deriveRecordingUiState({ ...base, pending: "start" })).toBe("starting");
    expect(deriveRecordingUiState({ ...base, latest: rec("r1", "active"), pending: "stop" })).toBe("stopping");
  });

  it("chưa có bản ghi / bản ghi cũ đã xong -> idle", () => {
    expect(deriveRecordingUiState(base)).toBe("idle");
    expect(deriveRecordingUiState({ ...base, latest: rec("r1", "completed") })).toBe("idle");
  });

  it("bản ghi mở -> active; nhưng đúng bản vừa dừng (Egress còn chốt file) -> stopping", () => {
    expect(deriveRecordingUiState({ ...base, latest: rec("r1", "active") })).toBe("active");
    expect(deriveRecordingUiState({ ...base, latest: rec("r1", "active"), stoppingId: "r1" })).toBe("stopping");
  });

  it("vừa bắt đầu mà danh sách chưa tải lại -> tin kết quả start", () => {
    expect(
      deriveRecordingUiState({ ...base, latest: rec("old", "completed"), lastAction: { recordingId: "new", status: "starting" } })
    ).toBe("active");
  });

  it("failed chỉ báo cho lần thao tác này, không cho bản ghi lỗi cũ", () => {
    expect(deriveRecordingUiState({ ...base, latest: rec("r1", "failed") })).toBe("idle");
    expect(deriveRecordingUiState({ ...base, latest: rec("r1", "failed"), lastAction: { recordingId: "r1", status: "starting" } })).toBe(
      "failed"
    );
    expect(deriveRecordingUiState({ ...base, latest: rec("r1", "completed"), lastAction: { recordingId: "r1", status: "failed" } })).toBe(
      "failed"
    );
  });
});

describe("recordingPollInterval", () => {
  it("đang ghi hoặc đang dừng -> poll dày; không ghi -> làm mới URL trước khi hết hạn 1 giờ", () => {
    expect(recordingPollInterval([rec("r1", "active")], null)).toBe(RECORDING_ACTIVE_POLL_MS);
    expect(recordingPollInterval([rec("r1", "completed")], "r1")).toBe(RECORDING_ACTIVE_POLL_MS);
    expect(recordingPollInterval([rec("r1", "completed")], null)).toBe(RECORDING_IDLE_REFRESH_MS);
    expect(RECORDING_IDLE_REFRESH_MS).toBeLessThan(60 * 60 * 1000);
  });
});
