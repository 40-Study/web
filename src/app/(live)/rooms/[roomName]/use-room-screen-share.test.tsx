import { act, renderHook, waitFor } from "@testing-library/react";
import { LocalParticipant, ParticipantEvent, Track, type LocalTrackPublication } from "livekit-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Participant dùng instance LocalParticipant thật của livekit-client; chỉ hook lấy participant từ context bị thay.
const lk = vi.hoisted(() => ({ participant: null as unknown }));
vi.mock("@livekit/components-react", () => ({
  useLocalParticipant: () => ({ localParticipant: lk.participant }),
  useParticipants: () => [],
}));

import { useRoomScreenShare, waitForScreenSharePermission } from "./use-room-screen-share";

// Sự kiện local của livekit-client mang theo publication; test chỉ cần đúng tên sự kiện.
const emitLocal = (p: LocalParticipant, event: ParticipantEvent.LocalTrackPublished | ParticipantEvent.LocalTrackUnpublished) =>
  p.emit(event, {} as LocalTrackPublication);

function makeParticipant() {
  // Instance thật của LocalParticipant (EventEmitter thật, đúng tên sự kiện nó phát) nhưng không dựng RTCEngine/kết nối.
  const p = Object.create(LocalParticipant.prototype) as LocalParticipant;
  let publication: Pick<LocalTrackPublication, "isMuted"> | undefined;
  vi.spyOn(p, "getTrackPublication").mockImplementation((source) => (source === Track.Source.ScreenShare ? (publication as LocalTrackPublication | undefined) : undefined));
  const setScreenShareEnabled = vi.fn(async (enabled: boolean) => {
    publication = enabled ? { isMuted: false } : undefined;
    emitLocal(p, enabled ? ParticipantEvent.LocalTrackPublished : ParticipantEvent.LocalTrackUnpublished);
    return undefined;
  });
  p.setScreenShareEnabled = setScreenShareEnabled as unknown as LocalParticipant["setScreenShareEnabled"];
  return { p, setScreenShareEnabled, setPublication: (v: typeof publication) => (publication = v) };
}

describe("waitForScreenSharePermission", () => {
  it("camera/microphone permission alone does not approve screen sharing", async () => {
    const { p } = makeParticipant();
    Object.defineProperty(p, "permissions", { configurable: true, value: {
      canPublish: true,
      canPublishSources: [Track.sourceToProto(Track.Source.Camera), Track.sourceToProto(Track.Source.Microphone)],
    }});
    expect(await waitForScreenSharePermission(p, 1)).toBe(false);
  });

  it("screen source approval allows sharing", async () => {
    const { p } = makeParticipant();
    Object.defineProperty(p, "permissions", { configurable: true, value: {
      canPublish: true, canPublishSources: [Track.sourceToProto(Track.Source.ScreenShare)],
    }});
    expect(await waitForScreenSharePermission(p, 1)).toBe(true);
  });
});

describe("useRoomScreenShare với LocalParticipant thật", () => {
  let ctx: ReturnType<typeof makeParticipant>;
  beforeEach(() => {
    ctx = makeParticipant();
    lk.participant = ctx.p;
  });

  it("isScreenSharing chuyển true khi LocalParticipant phát localTrackPublished, false khi localTrackUnpublished", async () => {
    const { result } = renderHook(() => useRoomScreenShare({ isHost: true }));
    expect(result.current.isScreenSharing).toBe(false);

    ctx.setPublication({ isMuted: false });
    act(() => {
      emitLocal(ctx.p, ParticipantEvent.LocalTrackPublished);
    });
    await waitFor(() => expect(result.current.isScreenSharing).toBe(true));

    ctx.setPublication(undefined);
    act(() => {
      emitLocal(ctx.p, ParticipantEvent.LocalTrackUnpublished);
    });
    await waitFor(() => expect(result.current.isScreenSharing).toBe(false));
  });

  it("host bấm lần 1 bật, lần 2 dừng hẳn (không chỉ unmute)", async () => {
    const { result } = renderHook(() => useRoomScreenShare({ isHost: true }));
    await act(async () => {
      await result.current.handleScreenShareClick();
    });
    expect(ctx.setScreenShareEnabled).toHaveBeenLastCalledWith(true);
    await waitFor(() => expect(result.current.isScreenSharing).toBe(true));

    await act(async () => {
      await result.current.handleScreenShareClick();
    });
    expect(ctx.setScreenShareEnabled).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(result.current.isScreenSharing).toBe(false));
  });

  it("học sinh đang chia sẻ bấm nút thì dừng publish và báo share_stopped cho host", async () => {
    ctx.setPublication({ isMuted: false });
    const publishData = vi.spyOn(ctx.p, "publishData").mockResolvedValue(undefined);
    const { result } = renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1" }));
    await waitFor(() => expect(result.current.isScreenSharing).toBe(true));

    await act(async () => {
      await result.current.handleScreenShareClick();
    });
    expect(ctx.setScreenShareEnabled).toHaveBeenCalledWith(false);
    expect(publishData).toHaveBeenCalledTimes(1);
    expect(new TextDecoder().decode(publishData.mock.calls[0][0] as Uint8Array)).toContain("share_stopped");
    await waitFor(() => expect(result.current.isScreenSharing).toBe(false));
  });
  it("đồng giảng viên (canManage) có host trong phòng vẫn bật/tắt thẳng, không xin phép cũng không báo share_stopped", async () => {
    const publishData = vi.spyOn(ctx.p, "publishData").mockResolvedValue(undefined);
    const onRequestShare = vi.fn();
    const { result } = renderHook(() => useRoomScreenShare({ isHost: false, canManage: true, hostId: "teacher-1", onRequestShare }));

    await act(async () => {
      await result.current.handleScreenShareClick();
    });
    expect(ctx.setScreenShareEnabled).toHaveBeenCalledWith(true);
    await waitFor(() => expect(result.current.isScreenSharing).toBe(true));

    await act(async () => {
      await result.current.handleScreenShareClick();
    });
    expect(ctx.setScreenShareEnabled).toHaveBeenLastCalledWith(false);
    expect(onRequestShare).not.toHaveBeenCalled();
    expect(publishData).not.toHaveBeenCalled();
  });
});
