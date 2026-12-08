import { describe, expect, it, vi } from "vitest";
import { createPulseStore } from "./class-pulse-store";

const beat = { kind: "heartbeat", state: "focused", focus_score: 80, tab_hidden: false, camera_on: false, ts: 1 } as const;

describe("createPulseStore", () => {
  it("báo cho người đăng ký khi có gói mới và khi bỏ người rời", () => {
    const store = createPulseStore();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.apply("a", beat, 10);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().get("a")?.receivedAt).toBe(10);
    store.prune(new Set(["a"]));
    expect(listener).toHaveBeenCalledTimes(1);
    store.prune(new Set(["b"]));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().size).toBe(0);
    off();
    store.apply("a", beat, 11);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
