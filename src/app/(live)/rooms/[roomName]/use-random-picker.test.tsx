import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const svc = vi.hoisted(() => ({ getStudentsByClassId: vi.fn() }));
vi.mock("@/services/class.service", () => ({ classService: svc }));

import { useRandomPicker } from "./use-random-picker";
import { SPIN_DURATION_MS } from "./random-picker-logic";

const p = (identity: string, name = identity) => ({ identity, name });
const participants = [p("teacher", "Cô Lan"), p("s1", "An"), p("s2", "Bình")];

function setup(overrides: Partial<Parameters<typeof useRandomPicker>[0]> = {}) {
  const broadcast = vi.fn();
  const broadcastRef = { current: broadcast };
  const hook = renderHook((props: Parameters<typeof useRandomPicker>[0]) => useRandomPicker(props), {
    initialProps: { isHost: true, hostId: "teacher", classId: "class-1", participants, broadcastRef, ...overrides },
  });
  return { ...hook, broadcast };
}

beforeEach(() => {
  svc.getStudentsByClassId.mockReset().mockResolvedValue([
    { student_id: "s1", name: "An" },
    { student_id: "s2", name: "Bình" },
    { student_id: "s3", name: "Chi" },
  ]);
});
afterEach(() => vi.useRealTimers());

describe("useRandomPicker (host)", () => {
  it("chế độ trong phòng không có giáo viên; cả lớp lấy theo roster của lớp của buổi", async () => {
    const { result } = setup();
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.modalProps.rosterStatus).toBe("ready"));
    expect(svc.getStudentsByClassId).toHaveBeenCalledWith("class-1", 1);
    expect(result.current.modalProps.items.map((i) => i.identity)).toEqual(["s1", "s2"]);

    act(() => result.current.modalProps.onModeChange?.("class"));
    expect(result.current.modalProps.items.map((i) => i.identity)).toEqual(["s1", "s2", "s3"]);
  });

  it("phòng chỉ có giáo viên: không có ô nào, bấm quay không làm gì", async () => {
    const { result, broadcast } = setup({ participants: [p("teacher", "Cô Lan")] });
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.modalProps.rosterStatus).toBe("ready"));
    expect(result.current.modalProps.items).toEqual([]);
    broadcast.mockClear();
    act(() => result.current.modalProps.onPick?.());
    expect(result.current.modalProps.isSpinning).toBe(false);
    expect(broadcast).not.toHaveBeenCalled();
  });

  it("roster tải lỗi: đồng giảng viên mang cờ manager vẫn không có trong bánh xe", async () => {
    svc.getStudentsByClassId.mockRejectedValue(new Error("boom"));
    const { result } = setup({ participants: [p("teacher", "Cô Lan"), { ...p("co", "Thầy Nam"), isManager: true }, p("s1", "An")] });
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.modalProps.rosterStatus).toBe("error"));
    expect(result.current.modalProps.items.map((i) => i.identity)).toEqual(["s1"]);
  });

  it("roster tải xong sau khi mở: gửi lại danh sách ô đã lọc cho học sinh", async () => {
    const { result, broadcast } = setup({ participants: [p("teacher", "Cô Lan"), p("co", "Thầy Nam"), p("s1", "An"), p("s2", "Bình")] });
    act(() => result.current.toggle());
    expect(broadcast.mock.calls[0][0]).toMatchObject({ action: "show" });
    expect(broadcast.mock.calls[0][0].items.map((i: { identity: string }) => i.identity)).toEqual(["co", "s1", "s2"]);
    await waitFor(() => expect(result.current.modalProps.rosterStatus).toBe("ready"));
    const items = broadcast.mock.calls.filter((c) => c[0].action === "items").at(-1)![0].items;
    expect(items.map((i: { identity: string }) => i.identity)).toEqual(["s1", "s2"]);
  });

  it("chọn người trúng một lần, gửi kèm chỉ số ô; kết quả hiện sau khi bánh xe dừng đúng tên đó", async () => {
    const { result, broadcast } = setup();
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.modalProps.rosterStatus).toBe("ready"));
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    broadcast.mockClear();

    act(() => result.current.modalProps.onPick?.());
    expect(result.current.modalProps.isSpinning).toBe(true);
    expect(result.current.modalProps.winnerIndex).toBe(1);
    const spin = broadcast.mock.calls[0][0];
    expect(spin).toMatchObject({ type: "random", action: "spin", winnerIndex: 1, name: "Bình" });
    expect(spin.items.map((i: { identity: string }) => i.identity)).toEqual(["s1", "s2"]);

    act(() => { vi.advanceTimersByTime(SPIN_DURATION_MS - 1); });
    expect(result.current.modalProps.result).toBeNull();
    act(() => { vi.advanceTimersByTime(2); });
    expect(result.current.modalProps.isSpinning).toBe(false);
    expect(result.current.modalProps.result).toBe("Bình");
    expect(broadcast).toHaveBeenLastCalledWith({ type: "random", action: "result", name: "Bình" });
    vi.restoreAllMocks();
  });

  it("dọn timer khi unmount giữa lúc quay (không gửi kết quả)", async () => {
    const { result, unmount, broadcast } = setup();
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.modalProps.rosterStatus).toBe("ready"));
    vi.useFakeTimers();
    act(() => result.current.modalProps.onPick?.());
    broadcast.mockClear();
    unmount();
    act(() => { vi.advanceTimersByTime(SPIN_DURATION_MS * 2); });
    expect(broadcast).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("tải roster lỗi: cả lớp báo lỗi, trong phòng vẫn dùng được (chỉ bỏ host)", async () => {
    svc.getStudentsByClassId.mockRejectedValue(new Error("403"));
    const { result } = setup();
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.modalProps.rosterStatus).toBe("error"));
    expect(result.current.modalProps.items.map((i) => i.identity)).toEqual(["s1", "s2"]);
    act(() => result.current.modalProps.onModeChange?.("class"));
    expect(result.current.modalProps.items).toEqual([]);
  });

  it("buổi không gắn lớp: không gọi API, báo unavailable", async () => {
    const { result } = setup({ classId: null });
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.modalProps.rosterStatus).toBe("unavailable"));
    expect(svc.getStudentsByClassId).not.toHaveBeenCalled();
  });
});

describe("useRandomPicker (học sinh nhận sự kiện)", () => {
  it("bánh xe dùng danh sách và ô trúng do host gửi, kết quả theo tên host gửi", () => {
    vi.useFakeTimers();
    const { result } = setup({ isHost: false, hostId: "teacher" });
    const items = [p("s1", "An"), p("s2", "Bình"), p("s3", "Chi")];
    act(() => { result.current.handleEvent({ type: "random", action: "show", position: { x: 1, y: 2 }, items }); });
    expect(result.current.show).toBe(true);
    expect(result.current.modalProps.items).toEqual(items);

    act(() => { result.current.handleEvent({ type: "random", action: "spin", items, winnerIndex: 2, name: "Chi" }); });
    expect(result.current.modalProps.isSpinning).toBe(true);
    expect(result.current.modalProps.winnerIndex).toBe(2);
    act(() => { result.current.handleEvent({ type: "random", action: "result", name: "Chi" }); });
    expect(result.current.modalProps.isSpinning).toBe(false);
    expect(result.current.modalProps.result).toBe("Chi");
    expect(result.current.handleEvent({ type: "timer" })).toBe(false);
  });
});
