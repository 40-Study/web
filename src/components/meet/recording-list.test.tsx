import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RecordingList, sortRecordingsChronologically } from "./recording-list";
import type { LivestreamRecording } from "@/services/livestream-recording.service";

const rec = (id: string, startedAt: string, duration: number): LivestreamRecording =>
  ({
    id,
    session_id: "s1",
    status: "completed",
    started_at: startedAt,
    ended_at: null,
    duration_seconds: duration,
    playback_url: `https://minio.local/${id}.mp4`,
  }) as unknown as LivestreamRecording;

const query = (data: LivestreamRecording[]) => ({ data, isLoading: false, isError: false, error: null, refetch: vi.fn() });

describe("RecordingList: nhiều đoạn của một buổi", () => {
  it("xếp theo thời gian (cũ trước) và đánh nhãn Phần 1/2, Phần 2/2, dù backend trả mới nhất trước", () => {
    // 09/10/2026 09:00 VN và 08:55 VN, backend trả 09:00 trước.
    render(<RecordingList query={query([rec("late", "2026-10-09T02:00:00Z", 1962), rec("early", "2026-10-09T01:55:00Z", 312)])} />);
    const items = screen.getAllByTestId("recording-item");
    expect(within(items[0]).getByTestId("recording-part").textContent).toBe("Phần 1/2 · ");
    expect(items[0].textContent).toContain("08:55");
    expect(items[0].textContent).toContain("5 phút 12 giây");
    expect(within(items[1]).getByTestId("recording-part").textContent).toBe("Phần 2/2 · ");
    expect(items[1].textContent).toContain("09:00");
  });

  it("buổi chỉ có một đoạn: không có nhãn phần", () => {
    render(<RecordingList query={query([rec("only", "2026-10-09T01:55:00Z", 312)])} />);
    expect(screen.queryByTestId("recording-part")).toBeNull();
  });

  it("sắp xếp ổn định, đoạn thiếu giờ bắt đầu xuống cuối", () => {
    const sorted = sortRecordingsChronologically([
      { id: "x", started_at: null },
      { id: "b", started_at: "2026-10-09T02:00:00Z" },
      { id: "y", started_at: "" },
      { id: "a", started_at: "2026-10-09T01:00:00Z" },
    ]);
    expect(sorted.map((r) => r.id)).toEqual(["a", "b", "x", "y"]);
  });
});
