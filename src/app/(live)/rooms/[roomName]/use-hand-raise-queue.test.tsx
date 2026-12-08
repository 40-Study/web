import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { useHandRaiseQueue, type UseHandRaiseQueueOptions } from "./use-hand-raise-queue";

const people = [
  { identity: "host", name: "Cô Lan", isManager: true },
  { identity: "s1", name: "An" },
  { identity: "s2", name: "Bình" },
  { identity: "s3", name: "Chi" },
];

function setup(over: Partial<UseHandRaiseQueueOptions> = {}) {
  const broadcast = vi.fn();
  const base: UseHandRaiseQueueOptions = {
    isHost: true,
    hostId: "host",
    selfIdentity: "host",
    selfName: "Cô Lan",
    participants: people,
    broadcastRef: { current: broadcast },
    ...over,
  };
  const hook = renderHook((props: UseHandRaiseQueueOptions) => useHandRaiseQueue(props), { initialProps: base });
  return { ...hook, broadcast, base };
}

const raise = (identity: string, raised = true, name = "tự khai") => ({ type: "hand_raised", name, raised, senderIdentity: identity });
const lastQueueMessage = (broadcast: ReturnType<typeof vi.fn>) => [...broadcast.mock.calls].map((c) => c[0]).filter((m) => m.type === "hand_queue").at(-1);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useHandRaiseQueue (host)", () => {
  it("nhiều học sinh giơ tay cùng lúc không ghi đè nhau và có đúng thứ tự", () => {
    const onNewHand = vi.fn();
    const { result, broadcast } = setup({ onNewHand });
    act(() => {
      vi.setSystemTime(1000);
      result.current.handleEvent(raise("s2"));
      vi.setSystemTime(2000);
      result.current.handleEvent(raise("s1"));
    });
    expect(result.current.queue.map((e) => e.identity)).toEqual(["s2", "s1"]);
    expect(result.current.queue.map((e) => e.name)).toEqual(["Bình", "An"]);
    expect(onNewHand).toHaveBeenCalledTimes(2);
    expect(lastQueueMessage(broadcast).queue.map((e: { identity: string }) => e.identity)).toEqual(["s2", "s1"]);
  });

  it("host tải lại trang: tay gửi lại kèm mốc cũ giữ đúng thứ tự cũ dù tới theo thứ tự khác", () => {
    const { result } = setup();
    act(() => {
      vi.setSystemTime(50_000);
      result.current.handleEvent({ ...raise("s1"), raisedAt: 20_000 });
      vi.setSystemTime(50_100);
      result.current.handleEvent({ ...raise("s2"), raisedAt: 10_000 });
      vi.setSystemTime(50_200);
      result.current.handleEvent({ ...raise("s3"), raisedAt: 99_999 });
    });
    expect(result.current.queue.map((e) => [e.identity, e.raisedAt])).toEqual([
      ["s2", 10_000],
      ["s1", 20_000],
      ["s3", 50_200],
    ]);
  });

  it("giơ lại không nhân đôi, không đẩy xuống cuối và không rung chuông lần nữa", () => {
    const onNewHand = vi.fn();
    const { result } = setup({ onNewHand });
    act(() => {
      result.current.handleEvent(raise("s1"));
      vi.setSystemTime(Date.now() + 5000);
      result.current.handleEvent(raise("s2"));
      result.current.handleEvent(raise("s1"));
    });
    expect(result.current.queue.map((e) => e.identity)).toEqual(["s1", "s2"]);
    expect(onNewHand).toHaveBeenCalledTimes(2);
  });

  it("đồng giảng viên giơ tay không vào hàng của học sinh", () => {
    const { result } = setup({ participants: [...people, { identity: "ta", name: "Trợ giảng", isManager: true }] });
    act(() => void result.current.handleEvent(raise("ta")));
    expect(result.current.queue).toEqual([]);
  });

  it("học sinh hạ tay thì ra khỏi hàng; bỏ qua gói không có danh tính", () => {
    const { result } = setup();
    act(() => {
      result.current.handleEvent(raise("s1"));
      result.current.handleEvent({ type: "hand_raised", raised: true, name: "Giả" });
    });
    expect(result.current.queue).toHaveLength(1);
    act(() => void result.current.handleEvent(raise("s1", false)));
    expect(result.current.queue).toHaveLength(0);
  });

  it("gọi phát biểu, hạ một người, hạ tất cả đều phát lại hàng kèm danh sách bị hạ", () => {
    const { result, broadcast } = setup();
    act(() => {
      vi.setSystemTime(1);
      result.current.handleEvent(raise("s1"));
      vi.setSystemTime(2);
      result.current.handleEvent(raise("s2"));
      vi.setSystemTime(3);
      result.current.handleEvent(raise("s3"));
    });
    act(() => result.current.callOn("s1"));
    expect(lastQueueMessage(broadcast)).toMatchObject({ dismissed: ["s1"], called: "s1" });
    expect(result.current.queue.map((e) => e.identity)).toEqual(["s2", "s3"]);
    act(() => result.current.lower("s3"));
    expect(lastQueueMessage(broadcast)).toMatchObject({ dismissed: ["s3"], called: null });
    act(() => result.current.clear());
    expect(lastQueueMessage(broadcast)).toMatchObject({ queue: [], dismissed: ["s2"] });
    expect(result.current.queue).toEqual([]);
  });

  it("người rời phòng bị bỏ khỏi hàng", () => {
    const { result, rerender, base } = setup();
    act(() => void result.current.handleEvent(raise("s1")));
    rerender({ ...base, participants: people.filter((p) => p.identity !== "s1") });
    expect(result.current.queue).toEqual([]);
  });

  it("phát lại hàng cho người mới vào để người vào muộn khớp trạng thái", () => {
    const { result, rerender, base, broadcast } = setup();
    act(() => void result.current.handleEvent(raise("s1")));
    broadcast.mockClear();
    rerender({ ...base, participants: [...people, { identity: "s4", name: "Dũng" }] });
    expect(broadcast).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1100));
    expect(lastQueueMessage(broadcast).queue.map((e: { identity: string }) => e.identity)).toEqual(["s1"]);
  });

  it("trả hàng hiện tại khi có yêu cầu đồng bộ", () => {
    const { result, broadcast } = setup();
    act(() => void result.current.handleEvent(raise("s1")));
    broadcast.mockClear();
    act(() => void result.current.handleEvent({ type: "hand_queue_request", senderIdentity: "s2" }));
    expect(lastQueueMessage(broadcast).queue).toHaveLength(1);
  });
});

describe("useHandRaiseQueue (học sinh)", () => {
  const student = (over: Partial<UseHandRaiseQueueOptions> = {}) => setup({ isHost: false, selfIdentity: "s2", selfName: "Bình", ...over });
  const fromHost = (queue: { identity: string; raisedAt: number }[], extra: Record<string, unknown> = {}) => ({
    type: "hand_queue",
    queue: queue.map((e) => ({ ...e, name: e.identity })),
    dismissed: [],
    called: null,
    senderIdentity: "host",
    ...extra,
  });

  it("giơ tay gửi sự kiện và thấy vị trí khi giáo viên phát hàng", () => {
    const { result, broadcast } = student();
    act(() => result.current.toggleMyHand());
    expect(broadcast).toHaveBeenCalledWith({ type: "hand_raised", name: "Bình", raised: true });
    expect(result.current.myRaised).toBe(true);
    expect(result.current.myPosition).toBeNull();
    act(() => void result.current.handleEvent(fromHost([{ identity: "s1", raisedAt: 1 }, { identity: "s2", raisedAt: 2 }])));
    expect(result.current.myPosition).toBe(2);
    act(() => void result.current.handleEvent(fromHost([{ identity: "s2", raisedAt: 2 }])));
    expect(result.current.myPosition).toBe(1);
  });

  it("bị giáo viên hạ tay thì nút hạ theo; hàng của người khác phát tới không làm mất tay đang chờ", () => {
    const { result } = student();
    act(() => result.current.toggleMyHand());
    act(() => void result.current.handleEvent(fromHost([{ identity: "s1", raisedAt: 1 }])));
    expect(result.current.myRaised).toBe(true);
    act(() => void result.current.handleEvent(fromHost([], { dismissed: ["s2"] })));
    expect(result.current.myRaised).toBe(false);
  });

  it("vào muộn (hoặc tải lại trang) thấy mình đang trong hàng thì tự đồng bộ nút", () => {
    const { result } = student();
    act(() => void result.current.handleEvent(fromHost([{ identity: "s2", raisedAt: 1 }])));
    expect(result.current.myRaised).toBe(true);
    expect(result.current.myPosition).toBe(1);
  });

  it("chỉ tin gói hàng từ host", () => {
    const { result } = student();
    act(() => void result.current.handleEvent(fromHost([{ identity: "s2", raisedAt: 1 }], { senderIdentity: "s3" })));
    expect(result.current.queue).toEqual([]);
    expect(result.current.myRaised).toBe(false);
  });

  it("học sinh không giữ hàng: bỏ qua giơ tay của người khác", () => {
    const { result } = student();
    act(() => void result.current.handleEvent(raise("s1")));
    expect(result.current.queue).toEqual([]);
  });

  it("host vào lại: gửi lại tay đang giơ, hoặc xin hàng hiện tại nếu đang hạ", () => {
    const noHost = people.filter((p) => p.identity !== "host");
    const { result, rerender, base, broadcast } = student({ participants: noHost });
    act(() => void vi.advanceTimersByTime(1000));
    expect(broadcast).not.toHaveBeenCalled();
    rerender({ ...base, participants: people });
    act(() => void vi.advanceTimersByTime(600));
    expect(broadcast).toHaveBeenLastCalledWith({ type: "hand_queue_request" });
    act(() => result.current.toggleMyHand());
    rerender({ ...base, participants: noHost });
    rerender({ ...base, participants: people });
    act(() => void vi.advanceTimersByTime(600));
    expect(broadcast).toHaveBeenLastCalledWith({ type: "hand_raised", name: "Bình", raised: true });
  });

  it("host tải lại nhanh (không thấy host rời phòng): hàng rỗng từ host làm học sinh đang giơ tay gửi lại ngay", () => {
    const { result, broadcast } = student();
    act(() => result.current.toggleMyHand());
    act(() => void result.current.handleEvent(fromHost([{ identity: "s1", raisedAt: 5 }, { identity: "s2", raisedAt: 7 }])));
    broadcast.mockClear();
    act(() => void result.current.handleEvent(fromHost([])));
    expect(broadcast).toHaveBeenCalledTimes(1);
    expect(broadcast).toHaveBeenLastCalledWith({ type: "hand_raised", name: "Bình", raised: true, raisedAt: 7 });
    expect(result.current.myRaised).toBe(true);
    // Không giơ tay hoặc vừa bị hạ thì không gửi gì.
    act(() => void result.current.handleEvent(fromHost([], { dismissed: ["s2"] })));
    broadcast.mockClear();
    act(() => void result.current.handleEvent(fromHost([{ identity: "s1", raisedAt: 5 }])));
    expect(broadcast).not.toHaveBeenCalled();
  });

  it("host vào lại: gửi lại tay kèm mốc giơ tay host đã phát; giơ mới hoặc bị hạ thì bỏ mốc cũ", () => {
    const noHost = people.filter((p) => p.identity !== "host");
    const { result, rerender, base, broadcast } = student();
    act(() => result.current.toggleMyHand());
    act(() => void result.current.handleEvent(fromHost([{ identity: "s1", raisedAt: 5 }, { identity: "s2", raisedAt: 7 }])));
    rerender({ ...base, participants: noHost });
    rerender({ ...base, participants: people });
    act(() => void vi.advanceTimersByTime(600));
    expect(broadcast).toHaveBeenLastCalledWith({ type: "hand_raised", name: "Bình", raised: true, raisedAt: 7 });
    // Host mới vào phát hàng rỗng trước khi nhận tay gửi lại: vẫn giữ mốc cũ.
    act(() => void result.current.handleEvent(fromHost([])));
    rerender({ ...base, participants: noHost });
    rerender({ ...base, participants: people });
    act(() => void vi.advanceTimersByTime(600));
    expect(broadcast).toHaveBeenLastCalledWith({ type: "hand_raised", name: "Bình", raised: true, raisedAt: 7 });
    act(() => void result.current.handleEvent(fromHost([], { dismissed: ["s2"] })));
    act(() => result.current.toggleMyHand());
    expect(broadcast).toHaveBeenLastCalledWith({ type: "hand_raised", name: "Bình", raised: true });
    rerender({ ...base, participants: noHost });
    rerender({ ...base, participants: people });
    act(() => void vi.advanceTimersByTime(600));
    expect(broadcast).toHaveBeenLastCalledWith({ type: "hand_raised", name: "Bình", raised: true });
  });

  describe("tay giơ sống sót qua việc tải lại trang của chính học sinh", () => {
    beforeEach(() => window.sessionStorage.clear());
    const reloaded = (over: Partial<UseHandRaiseQueueOptions> = {}) => student({ roomId: "room-1", ...over });

    it("giơ tay rồi tải lại: nút vẫn là 'đang giơ' và gửi lại kèm mốc host đã phát khi host có mặt", () => {
      const first = reloaded();
      act(() => first.result.current.toggleMyHand());
      act(() => void first.result.current.handleEvent(fromHost([{ identity: "s1", raisedAt: 5 }, { identity: "s2", raisedAt: 7 }])));
      first.unmount();

      const noHost = people.filter((p) => p.identity !== "host");
      const second = reloaded({ participants: noHost });
      expect(second.result.current.myRaised).toBe(true);
      second.broadcast.mockClear();
      second.rerender({ ...second.base, participants: people });
      act(() => void vi.advanceTimersByTime(600));
      expect(second.broadcast).toHaveBeenLastCalledWith({ type: "hand_raised", name: "Bình", raised: true, raisedAt: 7 });
    });

    it("hạ tay (tự hạ hoặc bị giáo viên hạ) thì tải lại không còn giơ", () => {
      const first = reloaded();
      act(() => first.result.current.toggleMyHand());
      act(() => first.result.current.toggleMyHand());
      first.unmount();
      expect(reloaded().result.current.myRaised).toBe(false);

      const second = reloaded();
      act(() => second.result.current.toggleMyHand());
      act(() => void second.result.current.handleEvent(fromHost([], { dismissed: ["s2"] })));
      second.unmount();
      expect(reloaded().result.current.myRaised).toBe(false);
    });

    it("lưu theo từng phòng và bỏ bản đã quá cũ", () => {
      const first = reloaded();
      act(() => first.result.current.toggleMyHand());
      first.unmount();
      expect(student({ roomId: "room-2" }).result.current.myRaised).toBe(false);

      vi.setSystemTime(Date.now() + 7 * 60 * 60 * 1000);
      expect(reloaded().result.current.myRaised).toBe(false);
    });

    it("host không lưu cũng không khôi phục tay giơ", () => {
      window.sessionStorage.setItem("hand-raise:room-1", JSON.stringify({ raisedAt: 1, savedAt: Date.now() }));
      expect(setup({ roomId: "room-1" }).result.current.myRaised).toBe(false);
    });
  });
});
