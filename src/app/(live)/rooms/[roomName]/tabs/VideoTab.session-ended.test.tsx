import { render } from "@testing-library/react";
import { DisconnectReason } from "livekit-client";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** VideoTab báo buổi kết thúc khi nhận gói session_ended của máy chủ hoặc LiveKit ngắt vì phòng bị xoá (ROOM_DELETED). */
const lk = vi.hoisted(() => ({
  onDisconnected: undefined as undefined | ((reason?: DisconnectReason) => void),
  channels: new Map<string, (msg: { payload: Uint8Array; topic?: string; from?: { identity: string } }) => void>(),
}));

vi.mock("@livekit/components-react", () => ({
  LiveKitRoom: ({ children, onDisconnected }: { children: ReactNode; onDisconnected?: (r?: DisconnectReason) => void }) => {
    lk.onDisconnected = onDisconnected;
    return <>{children}</>;
  },
  LayoutContextProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useDataChannel: (topic: string, cb: (msg: { payload: Uint8Array; topic?: string }) => void) => {
    lk.channels.set(topic, cb);
    return { isSending: false, send: vi.fn(), message: undefined };
  },
  useLocalParticipant: () => ({ localParticipant: { identity: "me" } }),
  useConnectionState: () => "connected",
  useRoomContext: () => ({ on: vi.fn(), off: vi.fn() }),
  useParticipants: () => [],
}));
vi.mock("../room-action-bar", () => ({ RoomActionBar: () => null }));
vi.mock("../room-header", () => ({ RoomHeader: () => null }));
vi.mock("../room-side-panel", () => ({ RoomSidePanel: () => null }));
vi.mock("../video-stage", () => ({ VideoStage: () => null }));

import VideoTab from "./VideoTab";

const packet = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));

beforeEach(() => {
  lk.onDisconnected = undefined;
  lk.channels.clear();
});

describe("VideoTab — buổi học kết thúc", () => {
  it("gói session_ended của máy chủ gọi onSessionEnded; gói do người trong phòng phát thì bỏ qua", () => {
    const onSessionEnded = vi.fn();
    render(<VideoTab token="t" serverUrl="wss://x" onSessionEnded={onSessionEnded} />);
    const deliver = lk.channels.get("session_ended")!;
    deliver({ payload: packet({ type: "session_ended" }), topic: "session_ended", from: { identity: "student-2" } });
    expect(onSessionEnded).not.toHaveBeenCalled();
    deliver({ payload: packet({ type: "session_ended" }), topic: "session_ended" });
    expect(onSessionEnded).toHaveBeenCalledTimes(1);
  });

  it("ngắt vì ROOM_DELETED gọi onSessionEnded; mất mạng thì không", () => {
    const onSessionEnded = vi.fn();
    render(<VideoTab token="t" serverUrl="wss://x" onSessionEnded={onSessionEnded} />);
    lk.onDisconnected!(DisconnectReason.SIGNAL_CLOSE);
    expect(onSessionEnded).not.toHaveBeenCalled();
    lk.onDisconnected!(DisconnectReason.ROOM_DELETED);
    expect(onSessionEnded).toHaveBeenCalledTimes(1);
  });
});
