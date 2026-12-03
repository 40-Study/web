import { EventEmitter } from "node:events";
import { act, render } from "@testing-library/react";
import { RoomEvent } from "livekit-client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StudyRoomReporter } from "./study-room-reporter";

const lk = vi.hoisted(() => ({ room: null as unknown, mic: {} as Record<string, unknown> }));
vi.mock("@livekit/components-react", () => ({
  useRoomContext: () => lk.room,
  useLocalParticipant: () => lk.mic,
}));

class FakeRoom extends EventEmitter {
  constructor(public metadata?: string) {
    super();
  }
}

describe("StudyRoomReporter", () => {
  beforeEach(() => {
    lk.mic = { microphoneTrack: undefined, isMicrophoneEnabled: false };
  });

  const mount = (room: FakeRoom) => {
    lk.room = room;
    const onAiNotesChange = vi.fn();
    const onLocalMicChange = vi.fn();
    render(<StudyRoomReporter onAiNotesChange={onAiNotesChange} onLocalMicChange={onLocalMicChange} />);
    return { onAiNotesChange, onLocalMicChange };
  };

  it("reports the flag already present in the room metadata on mount", () => {
    expect(mount(new FakeRoom('{"ai_notes":"on"}')).onAiNotesChange).toHaveBeenLastCalledWith(true);
    expect(mount(new FakeRoom('{"ai_notes":"off"}')).onAiNotesChange).toHaveBeenLastCalledWith(false);
    expect(mount(new FakeRoom(undefined)).onAiNotesChange).toHaveBeenLastCalledWith(false);
  });

  it("follows RoomMetadataChanged on and off, and ignores bad JSON", () => {
    const room = new FakeRoom("{}");
    const { onAiNotesChange } = mount(room);
    act(() => void room.emit(RoomEvent.RoomMetadataChanged, '{"ai_notes":"on","is_chat_enabled":true}'));
    expect(onAiNotesChange).toHaveBeenLastCalledWith(true);
    act(() => void room.emit(RoomEvent.RoomMetadataChanged, '{"ai_notes":"off"}'));
    expect(onAiNotesChange).toHaveBeenLastCalledWith(false);
    act(() => void room.emit(RoomEvent.RoomMetadataChanged, '{"ai_notes":"on"}'));
    act(() => void room.emit(RoomEvent.RoomMetadataChanged, "{broken"));
    expect(onAiNotesChange).toHaveBeenLastCalledWith(false);
  });

  it("stops listening when unmounted", () => {
    const room = new FakeRoom("{}");
    lk.room = room;
    const { unmount } = render(<StudyRoomReporter onAiNotesChange={vi.fn()} />);
    unmount();
    expect(room.listenerCount(RoomEvent.RoomMetadataChanged)).toBe(0);
  });

  it("reports the local mic track and mute state", () => {
    const track = { id: "t" } as MediaStreamTrack;
    lk.mic = { microphoneTrack: { track: { mediaStreamTrack: track }, isMuted: false }, isMicrophoneEnabled: true };
    expect(mount(new FakeRoom()).onLocalMicChange).toHaveBeenLastCalledWith({ track, muted: false });
    lk.mic = { microphoneTrack: { track: { mediaStreamTrack: track }, isMuted: true }, isMicrophoneEnabled: true };
    expect(mount(new FakeRoom()).onLocalMicChange).toHaveBeenLastCalledWith({ track, muted: true });
    lk.mic = { microphoneTrack: undefined, isMicrophoneEnabled: false };
    expect(mount(new FakeRoom()).onLocalMicChange).toHaveBeenLastCalledWith({ track: null, muted: true });
  });
});
