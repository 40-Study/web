import { EventEmitter } from "node:events";
import { render } from "@testing-library/react";
import { RoomEvent } from "livekit-client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LIVE_POLL_TOPIC } from "@/lib/live-poll";
import { LivePollReceiver } from "./live-poll-receiver";

const lk = vi.hoisted(() => ({ room: null as unknown, dataHandler: null as null | ((msg: unknown) => void) }));
vi.mock("@livekit/components-react", () => ({
  useRoomContext: () => lk.room,
  useDataChannel: (_topic: string, handler: (msg: unknown) => void) => {
    lk.dataHandler = handler;
  },
}));

const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

describe("LivePollReceiver", () => {
  beforeEach(() => {
    lk.room = new EventEmitter();
    lk.dataHandler = null;
  });

  it("nối lại LiveKit thì gọi onReconnected; gỡ listener khi unmount", () => {
    const room = lk.room as EventEmitter;
    const onReconnected = vi.fn();
    const { unmount } = render(<LivePollReceiver onReconnected={onReconnected} />);
    room.emit(RoomEvent.Reconnected);
    room.emit(RoomEvent.Reconnected);
    expect(onReconnected).toHaveBeenCalledTimes(2);
    unmount();
    room.emit(RoomEvent.Reconnected);
    expect(onReconnected).toHaveBeenCalledTimes(2);
    expect(room.listenerCount(RoomEvent.Reconnected)).toBe(0);
  });

  it("chuyển gói máy chủ lên onPacket và bỏ gói có người gửi", () => {
    const onPacket = vi.fn();
    render(<LivePollReceiver onPacket={onPacket} />);
    const poll = { id: "p1", session_id: "s1", question: "Q", options: ["a", "b"], kind: "choice", status: "open" };
    const payload = bytes({ type: "poll_opened", poll, timestamp: 1 });
    lk.dataHandler?.({ payload, topic: LIVE_POLL_TOPIC });
    expect(onPacket).toHaveBeenCalledTimes(1);
    lk.dataHandler?.({ payload, topic: LIVE_POLL_TOPIC, from: { identity: "student-1" } });
    expect(onPacket).toHaveBeenCalledTimes(1);
  });
});
