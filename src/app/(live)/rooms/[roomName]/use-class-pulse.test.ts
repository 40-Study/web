import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { encodePulse, type PulsePayload } from "@/lib/class-pulse";
import { useClassPulse, type UseClassPulseOptions } from "./use-class-pulse";

const beat: PulsePayload = { kind: "heartbeat", state: "drifting", focus_score: 41, tab_hidden: true, camera_on: false, ts: 1 };
const people = [
  { identity: "host", name: "Cô Lan", isManager: true },
  { identity: "ta", name: "Trợ giảng", isManager: true },
  { identity: "s1", name: "An" },
  { identity: "s2", name: "Bình" },
];

function setup(over: Partial<UseClassPulseOptions> = {}) {
  const base: UseClassPulseOptions = { isManager: false, hostId: "host", selfIdentity: "s1", participants: people, ...over };
  return renderHook((p: UseClassPulseOptions) => useClassPulse(p), { initialProps: base });
}

describe("useClassPulse: học sinh gửi", () => {
  it("gửi tới host và người điều hành, không tới học sinh khác", async () => {
    const { result } = setup();
    const publisher = vi.fn().mockResolvedValue(true);
    act(() => result.current.setPublisher(publisher));
    await result.current.publishPulse(beat, false);
    const [bytes, options] = publisher.mock.calls[0];
    expect(new TextDecoder().decode(bytes)).toContain("drifting");
    expect(options.reliable).toBe(false);
    expect([...options.destinationIdentities].sort()).toEqual(["host", "ta"]);
  });

  it("không có người nhận thì không gửi (rỗng sẽ thành phát cả phòng)", async () => {
    const { result } = setup({ hostId: null, participants: [{ identity: "s1", name: "An" }, { identity: "s2", name: "Bình" }] });
    const publisher = vi.fn().mockResolvedValue(true);
    act(() => result.current.setPublisher(publisher));
    expect(await result.current.publishPulse(beat, true)).toBe(false);
    expect(publisher).not.toHaveBeenCalled();
  });

  it("chưa có đường gửi (phòng chưa kết nối) thì trả false", async () => {
    const { result } = setup();
    expect(await result.current.publishPulse(beat, false)).toBe(false);
  });
});

describe("useClassPulse: giáo viên nhận", () => {
  it("nhận gói theo danh tính người gửi thật", () => {
    const { result } = setup({ isManager: true, selfIdentity: "host" });
    act(() => result.current.handlePacket(encodePulse(beat), "s1"));
    expect(result.current.store.getSnapshot().get("s1")).toMatchObject({ state: "drifting", focusScore: 41, tabHidden: true });
  });

  it("bỏ gói hỏng, gói của chính mình, của người điều hành, gói thiếu danh tính", () => {
    const { result } = setup({ isManager: true, selfIdentity: "host" });
    act(() => {
      result.current.handlePacket(new TextEncoder().encode("garbage"), "s1");
      result.current.handlePacket(encodePulse(beat), "host");
      result.current.handlePacket(encodePulse(beat), "ta");
      result.current.handlePacket(encodePulse(beat), undefined);
    });
    expect(result.current.store.getSnapshot().size).toBe(0);
  });

  it("học sinh không lưu gói nhận được", () => {
    const { result } = setup();
    act(() => result.current.handlePacket(encodePulse(beat), "s2"));
    expect(result.current.store.getSnapshot().size).toBe(0);
  });

  it("học sinh rời phòng thì bị bỏ khỏi kho", () => {
    const { result, rerender } = setup({ isManager: true, selfIdentity: "host" });
    act(() => result.current.handlePacket(encodePulse(beat), "s1"));
    rerender({ isManager: true, hostId: "host", selfIdentity: "host", participants: people.filter((p) => p.identity !== "s1") });
    expect(result.current.store.getSnapshot().has("s1")).toBe(false);
  });
});
