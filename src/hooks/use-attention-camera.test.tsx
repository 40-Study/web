import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MODEL_LOAD_TIMEOUT_MS, cameraErrorMessage, useAttentionCamera } from "./use-attention-camera";

const workers: { terminate: ReturnType<typeof vi.fn> }[] = [];
class FakeWorker {
  onmessage: unknown = null;
  onerror: unknown = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() {
    workers.push(this);
  }
}

function fakeStream() {
  const track = { stop: vi.fn(), addEventListener: vi.fn() };
  return { track, stream: { getTracks: () => [track], getVideoTracks: () => [track] } };
}

describe("useAttentionCamera", () => {
  let resolvePlay!: () => void;

  beforeEach(() => {
    workers.length = 0;
    vi.stubGlobal("Worker", FakeWorker);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(
      () => new Promise<void>((resolve) => (resolvePlay = resolve))
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("không dựng worker khi đã tắt/unmount trong lúc video.play() còn đang chờ", async () => {
    const { track, stream } = fakeStream();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });
    const { unmount } = renderHook(() => useAttentionCamera(true));
    await act(async () => {}); // getUserMedia xong, đang chờ play()
    unmount();
    await act(async () => resolvePlay());
    expect(workers).toHaveLength(0);
    expect(track.stop).toHaveBeenCalled();
  });

  it("dựng đúng một worker khi vẫn đang bật sau play()", async () => {
    const { stream } = fakeStream();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });
    const { unmount } = renderHook(() => useAttentionCamera(true));
    await act(async () => {});
    await act(async () => resolvePlay());
    expect(workers).toHaveLength(1);
    unmount();
    expect(workers[0].terminate).toHaveBeenCalled();
  });

  it("báo lỗi thay vì kẹt ở hiệu chuẩn khi mô hình không tải xong", async () => {
    vi.useFakeTimers();
    try {
      const { stream } = fakeStream();
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
      });
      const { result } = renderHook(() => useAttentionCamera(true));
      await act(async () => {});
      await act(async () => resolvePlay());
      expect(workers).toHaveLength(1);
      expect(result.current.status).toBe("starting");
      await act(async () => {
        vi.advanceTimersByTime(MODEL_LOAD_TIMEOUT_MS + 1);
      });
      expect(result.current.status).toBe("error");
      expect(result.current.error).toMatch(/mô hình/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("giải thích vì sao không mở được camera", () => {
    expect(cameraErrorMessage(new DOMException("x", "NotAllowedError"))).toMatch(/chặn camera/);
    expect(cameraErrorMessage(new DOMException("x", "NotReadableError"))).toMatch(/ứng dụng khác/);
    expect(cameraErrorMessage(new DOMException("x", "NotFoundError"))).toMatch(/Không tìm thấy/);
    expect(cameraErrorMessage(new Error("boom"))).toMatch(/Không mở được camera/);
  });
});
