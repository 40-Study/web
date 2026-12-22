import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttentionBin } from "@/lib/attention-bins";
import { useClassPulsePublisher, type ClassPulsePublisherOptions } from "./use-class-pulse-publisher";

const make = (over: Partial<ClassPulsePublisherOptions> = {}) => {
  const publish = vi.fn().mockResolvedValue(true);
  const props: ClassPulsePublisherOptions = {
    sharing: true,
    publish,
    state: "focused",
    focusScore: 88,
    cameraOn: true,
    isTabHidden: () => false,
    ...over,
  };
  const hook = renderHook((p: ClassPulsePublisherOptions) => useClassPulsePublisher(p), { initialProps: props });
  return { ...hook, publish, props };
};
const kinds = (publish: ReturnType<typeof vi.fn>) => publish.mock.calls.map((c) => c[0].kind);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useClassPulsePublisher", () => {
  it("gửi ngay một nhịp rồi mỗi 10 giây, không tin cậy, chỉ có số liệu tổng hợp", () => {
    const { publish } = make();
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls[0][0]).toMatchObject({ kind: "heartbeat", state: "focused", focus_score: 88, tab_hidden: false, camera_on: true });
    expect(publish.mock.calls[0][1]).toBe(false);
    act(() => void vi.advanceTimersByTime(30_000));
    expect(publish).toHaveBeenCalledTimes(4);
    for (const [payload] of publish.mock.calls) expect(Object.keys(payload).sort()).toEqual(["camera_on", "focus_score", "kind", "state", "tab_hidden", "ts"]);
  });

  it("nhịp phản ánh trạng thái mới nhất và việc rời tab", () => {
    let hidden = false;
    const { publish, rerender, props } = make({ isTabHidden: () => hidden });
    hidden = true;
    rerender({ ...props, state: "distracted", focusScore: 12, cameraOn: false, isTabHidden: () => hidden });
    act(() => void vi.advanceTimersByTime(10_000));
    expect(publish.mock.calls.at(-1)![0]).toMatchObject({ state: "distracted", focus_score: 12, tab_hidden: true, camera_on: false });
  });

  it("đóng bin gửi gói tin cậy với trạng thái bin và điểm cửa sổ đang hiển thị (không phải điểm riêng của bin)", () => {
    const { result, publish } = make();
    publish.mockClear();
    act(() => result.current.onBinClosed({ state: "drifting", focus_score: 47, camera_mode: "off" } as AttentionBin));
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ kind: "bin", state: "drifting", focus_score: 88, camera_on: false }), true);
  });

  it("tắt chia sẻ: dừng hẳn việc gửi, chỉ còn một gói off; bin đóng sau đó cũng không gửi", () => {
    const { result, publish, rerender, props } = make();
    publish.mockClear();
    rerender({ ...props, sharing: false });
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls[0]).toEqual([expect.objectContaining({ kind: "off" }), true]);
    publish.mockClear();
    act(() => void vi.advanceTimersByTime(60_000));
    act(() => result.current.onBinClosed({ state: "focused", focus_score: 90, camera_mode: "on" } as AttentionBin));
    expect(publish).not.toHaveBeenCalled();
  });

  it("mở lại chia sẻ thì gửi tiếp, không gửi off khi vốn chưa bật", () => {
    const { publish, rerender, props } = make({ sharing: false });
    expect(publish).not.toHaveBeenCalled();
    rerender({ ...props, sharing: true });
    expect(kinds(publish)).toEqual(["heartbeat"]);
  });

  it("gói đầu bị từ chối (phòng chưa kết nối) thì thử lại vài lần ngắn", async () => {
    const publish = vi.fn().mockResolvedValue(false);
    renderHook(() => useClassPulsePublisher({ sharing: true, publish, state: "focused", focusScore: 100, cameraOn: false, isTabHidden: () => false }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6500);
    });
    expect(publish.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(publish.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it("không có hàm gửi thì không làm gì", () => {
    const { rerender, props } = make({ publish: undefined });
    expect(() => act(() => void vi.advanceTimersByTime(20_000))).not.toThrow();
    rerender({ ...props, sharing: false });
  });

  it("dọn bộ hẹn khi gỡ", () => {
    const { publish, unmount } = make();
    unmount();
    publish.mockClear();
    act(() => void vi.advanceTimersByTime(60_000));
    expect(publish).not.toHaveBeenCalled();
  });
});
