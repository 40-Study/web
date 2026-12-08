import { beforeEach, describe, expect, it } from "vitest";
import { loadRaisedHand, saveRaisedHand } from "./hand-raise-persistence";

beforeEach(() => window.sessionStorage.clear());

describe("hand-raise-persistence", () => {
  it("lưu và đọc lại cờ giơ tay cùng mốc host đã phát, theo từng phòng", () => {
    saveRaisedHand("a", { raisedAt: 1000 }, 2000);
    expect(loadRaisedHand("a", 3000)).toEqual({ raisedAt: 1000 });
    expect(loadRaisedHand("b", 3000)).toBeNull();
    saveRaisedHand("a", { raisedAt: null }, 2000);
    expect(loadRaisedHand("a", 3000)).toEqual({ raisedAt: null });
  });

  it("xoá khi hạ tay", () => {
    saveRaisedHand("a", { raisedAt: 1 }, 2);
    saveRaisedHand("a", null);
    expect(loadRaisedHand("a")).toBeNull();
  });

  it("bỏ (và xoá) bản quá 6 giờ, bản có giờ lưu ở tương lai hoặc dữ liệu hỏng", () => {
    saveRaisedHand("old", { raisedAt: 1 }, 0);
    expect(loadRaisedHand("old", 6 * 60 * 60 * 1000 + 1)).toBeNull();
    expect(window.sessionStorage.getItem("hand-raise:old")).toBeNull();
    saveRaisedHand("future", { raisedAt: 1 }, 10_000);
    expect(loadRaisedHand("future", 5_000)).toBeNull();
    window.sessionStorage.setItem("hand-raise:bad", "{not json");
    expect(loadRaisedHand("bad")).toBeNull();
  });

  it("mốc host nằm ở tương lai hoặc sai kiểu thì bỏ mốc nhưng vẫn giữ tay đang giơ", () => {
    window.sessionStorage.setItem("hand-raise:a", JSON.stringify({ raisedAt: 99_999, savedAt: 1000 }));
    expect(loadRaisedHand("a", 2000)).toEqual({ raisedAt: null });
    window.sessionStorage.setItem("hand-raise:b", JSON.stringify({ raisedAt: "x", savedAt: 1000 }));
    expect(loadRaisedHand("b", 2000)).toEqual({ raisedAt: null });
  });

  it("không có sessionStorage (bị chặn) thì không ném lỗi", () => {
    const spy = Object.getOwnPropertyDescriptor(window, "sessionStorage")!;
    Object.defineProperty(window, "sessionStorage", { configurable: true, get: () => { throw new Error("blocked"); } });
    try {
      expect(() => saveRaisedHand("a", { raisedAt: 1 })).not.toThrow();
      expect(loadRaisedHand("a")).toBeNull();
    } finally {
      Object.defineProperty(window, "sessionStorage", spy);
    }
  });
});
