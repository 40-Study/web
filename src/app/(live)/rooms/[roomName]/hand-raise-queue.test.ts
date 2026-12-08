import { describe, expect, it } from "vitest";
import {
  acceptedRaisedAt,
  buildQueueMessage,
  clearQueue,
  lowerHand,
  parseQueueMessage,
  positionOf,
  pruneAbsent,
  raiseHand,
  type HandRaiseQueue,
} from "./hand-raise-queue";

const e = (identity: string, raisedAt: number) => ({ identity, name: identity.toUpperCase(), raisedAt });

describe("hand raise queue", () => {
  it("xếp theo thời điểm giơ tay", () => {
    let q: HandRaiseQueue = [];
    q = raiseHand(q, e("b", 20));
    q = raiseHand(q, e("a", 10));
    q = raiseHand(q, e("c", 30));
    expect(q.map((x) => x.identity)).toEqual(["a", "b", "c"]);
  });

  it("giơ lại không nhân đôi và không mất vị trí", () => {
    const q = raiseHand(raiseHand([], e("a", 10)), e("b", 20));
    expect(raiseHand(q, e("a", 99))).toBe(q);
    expect(positionOf(q, "a")).toBe(1);
  });

  it("hạ tay một người; người không có trong hàng thì không đổi", () => {
    const q = raiseHand(raiseHand([], e("a", 10)), e("b", 20));
    expect(lowerHand(q, "a").map((x) => x.identity)).toEqual(["b"]);
    expect(lowerHand(q, "zzz")).toBe(q);
  });

  it("xoá cả hàng", () => {
    const q = raiseHand([], e("a", 10));
    expect(clearQueue(q)).toEqual([]);
    expect(clearQueue([])).toEqual([]);
  });

  it("vị trí 1-based; null khi không có trong hàng hoặc chưa biết danh tính", () => {
    const q = raiseHand(raiseHand([], e("a", 10)), e("b", 20));
    expect(positionOf(q, "b")).toBe(2);
    expect(positionOf(q, "x")).toBeNull();
    expect(positionOf(q, null)).toBeNull();
  });

  it("bỏ người đã rời phòng nhưng bỏ qua danh sách rỗng", () => {
    const q = raiseHand(raiseHand([], e("a", 10)), e("b", 20));
    expect(pruneAbsent(q, new Set(["b"])).map((x) => x.identity)).toEqual(["b"]);
    expect(pruneAbsent(q, new Set(["a", "b", "c"]))).toBe(q);
    expect(pruneAbsent(q, new Set())).toBe(q);
  });

  it("gói hand_queue đi một vòng và loại mục hỏng", () => {
    const q = raiseHand(raiseHand([], e("a", 10)), e("b", 20));
    expect(parseQueueMessage(buildQueueMessage(q, ["x"], "a"))).toEqual({ type: "hand_queue", queue: [...q], dismissed: ["x"], called: "a" });
    const dirty = parseQueueMessage({ type: "hand_queue", queue: [{ identity: 5 }, null, { identity: "ok", raisedAt: 1 }], dismissed: [1, "d"] });
    expect(dirty?.queue).toEqual([{ identity: "ok", name: "ok", raisedAt: 1 }]);
    expect(dirty?.dismissed).toEqual(["d"]);
    expect(parseQueueMessage({ type: "other" })).toBeNull();
    expect(parseQueueMessage({ type: "hand_queue" })).toBeNull();
  });

  it("nhận mốc giơ tay gửi lại khi hợp lệ; mốc tương lai, quá cũ hoặc sai kiểu thì dùng giờ nhận", () => {
    const now = 10 * 60 * 60 * 1000;
    expect(acceptedRaisedAt(now - 60_000, now)).toBe(now - 60_000);
    expect(acceptedRaisedAt(now + 1, now)).toBe(now);
    expect(acceptedRaisedAt(now - 7 * 60 * 60 * 1000, now)).toBe(now);
    expect(acceptedRaisedAt("1", now)).toBe(now);
    expect(acceptedRaisedAt(Number.NaN, now)).toBe(now);
    expect(acceptedRaisedAt(undefined, now)).toBe(now);
  });
});
