import { act, renderHook } from "@testing-library/react";
import { EventEmitter } from "events";
import { ParticipantEvent, Track } from "livekit-client";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** LocalParticipant giả: phát đúng sự kiện mà livekit-client phát cho participant cục bộ. */
class FakeLocalParticipant extends EventEmitter {
  identity = "student-1";
  permissions: { canPublish: boolean } | undefined = { canPublish: true };
  screenPub: { source: Track.Source; isMuted: boolean } | undefined;
  publishData = vi.fn(async () => {});
  setScreenShareEnabled = vi.fn(async (on: boolean) => {
    if (on) {
      this.screenPub = { source: Track.Source.ScreenShare, isMuted: false };
      this.emit(ParticipantEvent.LocalTrackPublished, this.screenPub);
    } else if (this.screenPub) {
      const pub = this.screenPub;
      this.screenPub = undefined;
      this.emit(ParticipantEvent.LocalTrackUnpublished, pub);
    }
  });
  getTrackPublication(source: Track.Source) {
    return source === Track.Source.ScreenShare ? this.screenPub : undefined;
  }
}

const lk = vi.hoisted(() => ({ local: null as unknown, participants: [] as { identity: string }[] }));
vi.mock("@livekit/components-react", () => ({
  useLocalParticipant: () => ({ localParticipant: lk.local }),
  useParticipants: () => lk.participants,
}));

import { PERMISSION_TIMEOUT_MESSAGE, useRoomScreenShare, waitForScreenSharePermission } from "./use-room-screen-share";

let local: FakeLocalParticipant;
let approve: () => void = () => {};

function sentTypes() {
  return local.publishData.mock.calls.map((c) => JSON.parse(new TextDecoder().decode((c as unknown as [Uint8Array])[0])).type);
}

beforeEach(() => {
  local = new FakeLocalParticipant();
  lk.local = local;
  lk.participants = [{ identity: "teacher-1" }, { identity: "student-1" }];
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useRoomScreenShare", () => {
  it("giáo viên: chia sẻ xong nút chuyển sang đang chia sẻ, bấm lại thì dừng", async () => {
    const { result } = renderHook(() => useRoomScreenShare({ isHost: true, hostId: "teacher-1" }));
    expect(result.current.isScreenSharing).toBe(false);

    await act(() => result.current.handleScreenShareClick());
    expect(local.setScreenShareEnabled).toHaveBeenLastCalledWith(true);
    expect(result.current.isScreenSharing).toBe(true);

    await act(() => result.current.handleScreenShareClick());
    expect(local.setScreenShareEnabled).toHaveBeenLastCalledWith(false);
    expect(result.current.isScreenSharing).toBe(false);
    // Host không cần báo share_stopped cho ai.
    expect(local.publishData).not.toHaveBeenCalled();
  });

  it("học sinh đang chia sẻ bấm Dừng: dừng publish và báo share_stopped để host thu quyền", async () => {
    const onRequestShare = vi.fn();
    // Như VideoTab: cờ "được duyệt" tự hạ khi hook báo đã xử lý xong (onShareStarted).
    const { result } = renderHook(() => {
      const [approved, setApproved] = useState(false);
      approve = () => setApproved(true);
      return useRoomScreenShare({
        isHost: false,
        hostId: "teacher-1",
        shareApproved: approved,
        onRequestShare,
        onShareStarted: () => setApproved(false),
      });
    });

    await act(() => result.current.handleScreenShareClick());
    expect(onRequestShare).toHaveBeenCalledTimes(1); // có host: phải xin phép

    await act(async () => approve());
    expect(local.setScreenShareEnabled).toHaveBeenLastCalledWith(true);
    expect(result.current.isScreenSharing).toBe(true);

    await act(() => result.current.handleScreenShareClick());
    expect(local.setScreenShareEnabled).toHaveBeenLastCalledWith(false);
    expect(result.current.isScreenSharing).toBe(false);
    expect(sentTypes()).toEqual(["share_stopped"]);
    expect(onRequestShare).toHaveBeenCalledTimes(1);
  });

  it("học sinh dừng bằng nút của trình duyệt cũng báo share_stopped", async () => {
    local.screenPub = { source: Track.Source.ScreenShare, isMuted: false };
    const { result } = renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1" }));
    expect(result.current.isScreenSharing).toBe(true);

    await act(async () => {
      const pub = local.screenPub;
      local.screenPub = undefined;
      local.emit(ParticipantEvent.LocalTrackUnpublished, pub);
    });
    expect(result.current.isScreenSharing).toBe(false);
    expect(sentTypes()).toEqual(["share_stopped"]);
  });

  it("host đã thu quyền (canPublish=false) thì không báo share_stopped lại", async () => {
    local.screenPub = { source: Track.Source.ScreenShare, isMuted: false };
    const { result } = renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1" }));
    await act(async () => {
      local.permissions = { canPublish: false };
      const pub = local.screenPub;
      local.screenPub = undefined;
      local.emit(ParticipantEvent.LocalTrackUnpublished, pub);
    });
    expect(result.current.isScreenSharing).toBe(false);
    expect(local.publishData).not.toHaveBeenCalled();
  });

  it("được duyệt nhưng quyền không tới trong 10 giây: hiện lỗi rõ ràng, không bật chia sẻ", async () => {
    vi.useFakeTimers();
    local.permissions = { canPublish: false };
    const onShareStarted = vi.fn();
    const { result } = renderHook(() =>
      useRoomScreenShare({ isHost: false, hostId: "teacher-1", shareApproved: true, onShareStarted })
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(result.current.shareError).toBeNull(); // 3 giây cũ chưa phải hết giờ

    await act(async () => {
      await vi.advanceTimersByTimeAsync(7000);
    });
    expect(result.current.shareError).toBe(PERMISSION_TIMEOUT_MESSAGE);
    expect(onShareStarted).toHaveBeenCalled();
    expect(local.setScreenShareEnabled).not.toHaveBeenCalled();
  });
});

describe("waitForScreenSharePermission", () => {
  it("trả true ngay khi quyền tới trong lúc chờ", async () => {
    local.permissions = { canPublish: false };
    const p = waitForScreenSharePermission(local as never);
    local.permissions = { canPublish: true };
    local.emit(ParticipantEvent.ParticipantPermissionsChanged);
    await expect(p).resolves.toBe(true);
  });
});
