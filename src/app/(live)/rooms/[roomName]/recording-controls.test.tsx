/**
 * C3: nút ghi hình thật trong phòng live (thay state giả) + danh sách bản ghi xem lại.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";
import type { LivestreamRecording } from "@/services/livestream-recording.service";

const svc = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn(), list: vi.fn(), available: { value: undefined as boolean | undefined } }));
// Giữ các hàm thuần của module (recordingSource), chỉ thay phần gọi API.
vi.mock("@/services/livestream-recording.service", async (orig) => ({
  ...(await orig<typeof import("@/services/livestream-recording.service")>()),
  // Hook danh sách gọi listWithMeta; test vẫn điều khiển bằng svc.list.
  livestreamRecordingService: {
    ...svc,
    listWithMeta: async (id: string) => ({ recordings: await svc.list(id), recordingAvailable: svc.available.value }),
  },
}));

import { RecordingControls } from "./recording-controls";

const rec = (over: Partial<LivestreamRecording>): LivestreamRecording => ({
  id: "r1",
  status: "completed",
  started_at: "2026-11-29T10:00:00Z",
  ended_at: "2026-11-29T10:30:00Z",
  duration_seconds: 1800,
  playback_url: "https://minio.local/rec.mp4?sig=1",
  ...over,
});

function renderControls(canManage = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RecordingControls sessionId="s1" canManage={canManage} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  [svc.start, svc.stop, svc.list].forEach((fn) => fn.mockReset());
  svc.available.value = undefined;
  svc.list.mockResolvedValue([]);
});

describe("RecordingControls", () => {
  it("không phải host: không có nút ghi hình, vẫn mở được danh sách bản ghi", async () => {
    svc.list.mockResolvedValue([rec({})]);
    renderControls(false);
    expect(screen.queryByRole("button", { name: "Bắt đầu ghi hình" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Bản ghi buổi học" }));
    expect(await screen.findByRole("button", { name: "Xem lại bản ghi" })).toBeTruthy();
  });

  it("host bấm ghi -> gọi start; danh sách báo active -> nút thành 'Dừng ghi hình'", async () => {
    svc.start.mockResolvedValue({ recording_id: "r9", status: "starting" });
    renderControls();
    await waitFor(() => expect(svc.list).toHaveBeenCalled());
    svc.list.mockResolvedValue([rec({ id: "r9", status: "active", ended_at: null, duration_seconds: null, playback_url: null })]);
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu ghi hình" }));
    await waitFor(() => expect(svc.start).toHaveBeenCalledWith("s1"));
    expect(await screen.findByRole("button", { name: "Dừng ghi hình" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Đang ghi hình");
  });

  it("máy chủ chưa bật ghi hình: nút bị khoá, nói rõ lý do, bấm không gọi start", async () => {
    svc.available.value = false;
    renderControls();
    const button = await screen.findByRole("button", { name: /Máy chủ chưa bật ghi hình/ });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.textContent).toContain("Chưa bật");
    fireEvent.click(button);
    expect(svc.start).not.toHaveBeenCalled();
  });

  it("máy chủ đã bật ghi hình: nút bấm được như thường", async () => {
    svc.available.value = true;
    renderControls();
    await waitFor(() => expect(svc.list).toHaveBeenCalled());
    const button = screen.getByRole("button", { name: "Bắt đầu ghi hình" });
    expect((button as HTMLButtonElement).disabled).toBe(false);
  });

  it("người xem: chưa mở panel thì không gọi danh sách bản ghi", async () => {
    renderControls(false);
    await new Promise((r) => setTimeout(r, 50));
    expect(svc.list).not.toHaveBeenCalled();
  });

  it("panel là hộp thoại: focus vào panel, Tab vòng trong panel, Esc đóng và trả focus về nút mở", async () => {
    svc.list.mockResolvedValue([rec({})]);
    renderControls(false);
    const trigger = screen.getByRole("button", { name: "Bản ghi buổi học" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Bản ghi buổi học" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.contains(document.activeElement)).toBe(true);
    const close = within(dialog).getByRole("button", { name: "Đóng hộp thoại" });
    const watch = await screen.findByRole("button", { name: "Xem lại bản ghi" });
    close.focus();
    fireEvent.keyDown(close, { key: "Tab" });
    expect(document.activeElement).toBe(watch);
    fireEvent.keyDown(watch, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it("403 khi bấm ghi -> 'Bạn không có quyền ghi hình phiên này.'", async () => {
    svc.start.mockRejectedValue(new ApiError(403, "FORBIDDEN", "NOT_SESSION_HOST"));
    renderControls();
    await waitFor(() => expect(svc.list).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu ghi hình" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Bạn không có quyền ghi hình phiên này.");
  });

  it("409 RECORDING_ACTIVE -> báo rõ đang ghi", async () => {
    svc.start.mockRejectedValue(new ApiError(409, "RECORDING_ACTIVE", "RECORDING_ACTIVE"));
    renderControls();
    await waitFor(() => expect(svc.list).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu ghi hình" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Buổi học đang được ghi hình rồi.");
  });

  it("503 RECORDING_UNAVAILABLE -> báo máy chủ chưa bật ghi hình", async () => {
    svc.start.mockRejectedValue(new ApiError(503, "RECORDING_UNAVAILABLE", "RECORDING_UNAVAILABLE"));
    renderControls();
    await waitFor(() => expect(svc.list).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu ghi hình" }));
    expect((await screen.findByRole("alert")).textContent).toContain("chưa được bật trên máy chủ");
  });

  it("dừng trả 'stopping' -> nút khoá 'đang dừng' tới khi danh sách báo completed", async () => {
    svc.list.mockResolvedValue([rec({ id: "r1", status: "active", ended_at: null, duration_seconds: null, playback_url: null })]);
    svc.stop.mockResolvedValue({ recording_id: "r1", status: "stopping" });
    renderControls();
    fireEvent.click(await screen.findByRole("button", { name: "Dừng ghi hình" }));
    const stopping = await screen.findByRole("button", { name: "Đang dừng và lưu bản ghi…" });
    expect((stopping as HTMLButtonElement).disabled).toBe(true);
    expect(svc.stop).toHaveBeenCalledTimes(1);

    svc.list.mockResolvedValue([rec({ id: "r1" })]);
    // Poll dày (5 giây) khi đang chốt file; chờ tới khi danh sách báo xong.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5_200));
    });
    expect(await screen.findByRole("button", { name: "Bắt đầu ghi hình" })).toBeTruthy();
  }, 10_000);

  it("dừng trả 'failed' -> báo lỗi lưu file", async () => {
    svc.list.mockResolvedValue([rec({ id: "r1", status: "active", ended_at: null, duration_seconds: null, playback_url: null })]);
    svc.stop.mockResolvedValue({ recording_id: "r1", status: "failed" });
    renderControls();
    fireEvent.click(await screen.findByRole("button", { name: "Dừng ghi hình" }));
    expect((await screen.findByRole("alert")).textContent).toContain("gặp lỗi khi lưu file");
  });

  it("video báo lỗi tải (URL presigned hết hạn) -> tải lại danh sách lấy URL mới", async () => {
    svc.list.mockResolvedValue([rec({})]);
    renderControls(false);
    fireEvent.click(screen.getByRole("button", { name: "Bản ghi buổi học" }));
    fireEvent.click(await screen.findByRole("button", { name: "Xem lại bản ghi" }));
    const video = document.querySelector("video");
    expect(video?.getAttribute("src")).toBe("https://minio.local/rec.mp4?sig=1");
    const calls = svc.list.mock.calls.length;
    svc.list.mockResolvedValue([rec({ playback_url: "https://minio.local/rec.mp4?sig=2" })]);
    fireEvent.error(video as HTMLVideoElement);
    await waitFor(() => expect(svc.list.mock.calls.length).toBeGreaterThan(calls));
    await waitFor(() => expect(document.querySelector("video")?.getAttribute("src")).toBe("https://minio.local/rec.mp4?sig=2"));
  });
  it("buổi nhiều đoạn, danh sách cũ trước [đoạn 1 xong, đoạn 2 đang ghi]: host thấy 'Dừng ghi hình'", async () => {
    svc.list.mockResolvedValue([
      rec({ id: "r1" }),
      rec({ id: "r2", status: "active", started_at: "2026-11-29T10:40:00Z", ended_at: null, duration_seconds: null, playback_url: null }),
    ]);
    renderControls();
    expect(await screen.findByRole("button", { name: "Dừng ghi hình" })).toBeTruthy();
  });
});
