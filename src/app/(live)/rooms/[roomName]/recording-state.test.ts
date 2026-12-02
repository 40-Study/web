import { describe, expect, it } from "vitest";
import type { LivestreamRecording } from "@/services/livestream-recording.service";
import {
  canManageLiveRecording,
  currentRecording,
  RECORDING_VIEWER_POLL_MS,
  deriveRecordingUiState,
  RECORDING_ACTIVE_POLL_MS,
  RECORDING_IDLE_REFRESH_MS,
  recordingPollInterval,
  RECORDING_PENDING_SLOW_POLL_MS,
  trackPendingSince,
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

describe("canManageLiveRecording", () => {
  it("host, TEACHER, SYSTEM_ADMIN thấy nút; học viên/phụ huynh không", () => {
    expect(canManageLiveRecording(true, "STUDENT")).toBe(true);
    expect(canManageLiveRecording(false, "TEACHER")).toBe(true);
    expect(canManageLiveRecording(false, "system_admin")).toBe(true);
    expect(canManageLiveRecording(false, "STUDENT")).toBe(false);
    expect(canManageLiveRecording(false, "PARENT")).toBe(false);
    expect(canManageLiveRecording(false, null)).toBe(false);
  });
});

describe("recordingPollInterval", () => {
  it("người xem đang ghi -> 30 giây (không phải 5 giây của người điều khiển)", () => {
    expect(recordingPollInterval([rec("r1", "active")], null, RECORDING_VIEWER_POLL_MS)).toBe(30_000);
  });

  it("đang ghi hoặc đang dừng -> poll dày; không ghi -> làm mới URL trước khi hết hạn 1 giờ", () => {
    expect(recordingPollInterval([rec("r1", "active")], null)).toBe(RECORDING_ACTIVE_POLL_MS);
    expect(recordingPollInterval([rec("r1", "completed")], "r1")).toBe(RECORDING_ACTIVE_POLL_MS);
    expect(recordingPollInterval([rec("r1", "completed")], null)).toBe(RECORDING_IDLE_REFRESH_MS);
    expect(RECORDING_IDLE_REFRESH_MS).toBeLessThan(60 * 60 * 1000);
  });
});

describe("currentRecording: không dựa vào thứ tự danh sách", () => {
  const at = (id: string, status: LivestreamRecording["status"], startedAt: string): LivestreamRecording => ({
    ...rec(id, status),
    started_at: startedAt,
  });
  const r1 = at("r1", "completed", "2026-11-29T10:00:00Z");
  const r2 = at("r2", "active", "2026-11-29T10:40:00Z");

  it("[đoạn 1 đã xong, đoạn 2 đang ghi] (cũ trước) -> trạng thái active, đúng cả khi mới nhất trước", () => {
    for (const list of [[r1, r2], [r2, r1]]) {
      const latest = currentRecording(list);
      expect(latest?.id).toBe("r2");
      expect(deriveRecordingUiState({ latest, pending: null, stoppingId: null, lastAction: null })).toBe("active");
    }
  });

  it("vừa dừng đoạn 2 (stopping) mà danh sách còn báo active -> vẫn 'stopping', không cho dừng lần hai", () => {
    const latest = currentRecording([r1, r2]);
    expect(deriveRecordingUiState({ latest, pending: null, stoppingId: "r2", lastAction: null })).toBe("stopping");
  });

  it("không có bản đang mở -> bản bắt đầu muộn nhất; danh sách rỗng -> undefined", () => {
    const r3 = at("r3", "failed", "2026-11-29T11:00:00Z");
    expect(currentRecording([r3, r1])?.id).toBe("r3");
    expect(currentRecording([r1, r3])?.id).toBe("r3");
    expect(currentRecording([])).toBeUndefined();
    expect(currentRecording(undefined)).toBeUndefined();
  });
});

describe("recordingPollInterval: đang lưu link ngoài về hệ thống", () => {
  it("có bản import_status pending -> poll dày như khi đang ghi", () => {
    const pending = { ...rec("e1", "completed"), source: "external" as const, import_status: "pending" as const };
    expect(recordingPollInterval([pending], null, RECORDING_ACTIVE_POLL_MS)).toBe(RECORDING_ACTIVE_POLL_MS);
    expect(recordingPollInterval([{ ...pending, import_status: "done" as const }], null)).toBe(RECORDING_IDLE_REFRESH_MS);
  });

  it("pending quá 10 phút -> thưa lại 60 giây (không về nhịp nghỉ 50 phút); đang ghi hình thì vẫn dày", () => {
    const pending = { ...rec("e1", "completed"), source: "external" as const, import_status: "pending" as const };
    const start = Date.parse("2026-12-02T10:00:00Z");
    const since = new Map([["e1", start]]);
    expect(recordingPollInterval([pending], null, RECORDING_ACTIVE_POLL_MS, since, start + 9 * 60_000)).toBe(RECORDING_ACTIVE_POLL_MS);
    expect(recordingPollInterval([pending], null, RECORDING_ACTIVE_POLL_MS, since, start + 10 * 60_000)).toBe(RECORDING_PENDING_SLOW_POLL_MS);
    expect(recordingPollInterval([pending, rec("a1", "active")], null, RECORDING_ACTIVE_POLL_MS, since, start + 60 * 60_000)).toBe(RECORDING_ACTIVE_POLL_MS);
  });

  it("mốc pending tính theo từng bản: bản mới bắt đầu vẫn được poll dày dù bản cũ đã chờ lâu", () => {
    const p = (id: string) => ({ ...rec(id, "completed"), source: "external" as const, import_status: "pending" as const });
    const start = Date.parse("2026-12-02T10:00:00Z");
    const since = trackPendingSince([p("old")], new Map(), start);
    const later = start + 30 * 60_000;
    trackPendingSince([p("old"), p("new")], since, later);
    expect(since.get("old")).toBe(start);
    expect(since.get("new")).toBe(later);
    expect(recordingPollInterval([p("old"), p("new")], null, RECORDING_ACTIVE_POLL_MS, since, later + 60_000)).toBe(RECORDING_ACTIVE_POLL_MS);
    // Bản xong thì bỏ mốc.
    trackPendingSince([p("new")], since, later + 120_000);
    expect(since.has("old")).toBe(false);
  });
});
