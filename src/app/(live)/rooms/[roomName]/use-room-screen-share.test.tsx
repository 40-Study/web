import { act, renderHook, waitFor } from "@testing-library/react";
import { LocalParticipant, ParticipantEvent, Track, type LocalTrackPublication } from "livekit-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Participant dùng instance LocalParticipant thật của livekit-client; chỉ hook lấy participant từ context bị thay.
const lk = vi.hoisted(() => ({ participant: null as unknown, others: [] as { identity: string; isLocal?: boolean; attributes?: Record<string, string> }[] }));
vi.mock("@livekit/components-react", () => ({
  useLocalParticipant: () => ({ localParticipant: lk.participant }),
  useParticipants: () => lk.others,
}));

import { NO_APPROVER_MESSAGE, useRoomScreenShare, waitForScreenSharePermission } from "./use-room-screen-share";
import { SHARE_REQUEST_TIMEOUT_MS } from "./use-share-request-expiry";

// Sự kiện local của livekit-client mang theo publication (ở đây chỉ cần nguồn màn hình).
const emitLocal = (p: LocalParticipant, event: ParticipantEvent.LocalTrackPublished | ParticipantEvent.LocalTrackUnpublished) =>
  p.emit(event, { source: Track.Source.ScreenShare } as LocalTrackPublication);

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
    lk.others = [];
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

  const decodedPackets = (spy: { mock: { calls: unknown[][] } }) =>
    spy.mock.calls.map((c) => new TextDecoder().decode(c[0] as Uint8Array));

  it("học sinh đang chia sẻ bấm nút thì dừng publish và báo share_stopped đúng một lần", async () => {
    ctx.setPublication({ isMuted: false });
    const publishData = vi.spyOn(ctx.p, "publishData").mockResolvedValue(undefined);
    const { result } = renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1" }));
    await waitFor(() => expect(result.current.isScreenSharing).toBe(true));

    await act(async () => {
      await result.current.handleScreenShareClick();
    });
    expect(ctx.setScreenShareEnabled).toHaveBeenCalledWith(false);
    expect(publishData).toHaveBeenCalledTimes(1);
    expect(decodedPackets(publishData)[0]).toContain("share_stopped");
    await waitFor(() => expect(result.current.isScreenSharing).toBe(false));
  });

  it("học sinh dừng bằng nút Stop sharing của trình duyệt (track ended): cũng báo share_stopped để thu quyền", async () => {
    ctx.setPublication({ isMuted: false });
    const publishData = vi.spyOn(ctx.p, "publishData").mockResolvedValue(undefined);
    const { result } = renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1" }));
    await waitFor(() => expect(result.current.isScreenSharing).toBe(true));

    // livekit-client tự gỡ track khi sự kiện `ended` bắn, không qua nút của app.
    ctx.setPublication(undefined);
    act(() => {
      ctx.p.emit(ParticipantEvent.LocalTrackUnpublished, { source: Track.Source.ScreenShare } as LocalTrackPublication);
    });
    expect(publishData).toHaveBeenCalledTimes(1);
    expect(decodedPackets(publishData)[0]).toContain("share_stopped");
    await waitFor(() => expect(result.current.isScreenSharing).toBe(false));
  });

  it("gỡ track camera/mic của học sinh không bị coi là dừng chia sẻ màn hình", () => {
    const publishData = vi.spyOn(ctx.p, "publishData").mockResolvedValue(undefined);
    renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1" }));
    act(() => {
      ctx.p.emit(ParticipantEvent.LocalTrackUnpublished, { source: Track.Source.Camera } as LocalTrackPublication);
    });
    expect(publishData).not.toHaveBeenCalled();
  });

  it("host tự dừng chia sẻ không gửi share_stopped", () => {
    const publishData = vi.spyOn(ctx.p, "publishData").mockResolvedValue(undefined);
    renderHook(() => useRoomScreenShare({ isHost: true, hostId: "teacher-1" }));
    act(() => {
      ctx.p.emit(ParticipantEvent.LocalTrackUnpublished, { source: Track.Source.ScreenShare } as LocalTrackPublication);
    });
    expect(publishData).not.toHaveBeenCalled();
  });

  describe("học sinh xin chia sẻ", () => {
    afterEach(() => vi.useRealTimers());

    it("không có giáo viên/người điều hành trong phòng: báo ngay, không gửi yêu cầu, không tự cấp quyền", async () => {
      lk.others = [{ identity: "me", isLocal: true }, { identity: "student-2" }];
      const onRequestShare = vi.fn();
      const { result } = renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1", onRequestShare }));
      await act(async () => {
        await result.current.handleScreenShareClick();
      });
      expect(result.current.shareError).toBe(NO_APPROVER_MESSAGE);
      expect(onRequestShare).not.toHaveBeenCalled();
      expect(ctx.setScreenShareEnabled).not.toHaveBeenCalled();
    });

    it("có giáo viên: gửi yêu cầu xin phép; người điều hành khác host cũng được tính là người duyệt", async () => {
      lk.others = [{ identity: "me", isLocal: true }, { identity: "ta-1", attributes: { manager: "true" } }];
      const onRequestShare = vi.fn();
      const { result } = renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1", onRequestShare }));
      await act(async () => {
        await result.current.handleScreenShareClick();
      });
      expect(onRequestShare).toHaveBeenCalledTimes(1);
      expect(result.current.shareError).toBeNull();
    });

    it("đang chờ duyệt: bấm lần nữa là huỷ yêu cầu", async () => {
      lk.others = [{ identity: "me", isLocal: true }, { identity: "teacher-1" }];
      const onRequestShare = vi.fn();
      const onCancelShareRequest = vi.fn();
      const { result } = renderHook(() =>
        useRoomScreenShare({ isHost: false, hostId: "teacher-1", onRequestShare, pendingShareRequest: true, onCancelShareRequest })
      );
      await act(async () => {
        await result.current.handleScreenShareClick();
      });
      expect(onCancelShareRequest).toHaveBeenCalledTimes(1);
      expect(onRequestShare).not.toHaveBeenCalled();
    });

    it("quá thời gian chờ: tự huỷ và báo rõ", () => {
      vi.useFakeTimers();
      lk.others = [{ identity: "me", isLocal: true }, { identity: "teacher-1" }];
      const onCancelShareRequest = vi.fn();
      const { result } = renderHook(() =>
        useRoomScreenShare({ isHost: false, hostId: "teacher-1", pendingShareRequest: true, onCancelShareRequest })
      );
      act(() => {
        vi.advanceTimersByTime(SHARE_REQUEST_TIMEOUT_MS - 1);
      });
      expect(onCancelShareRequest).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(onCancelShareRequest).toHaveBeenCalledTimes(1);
      expect(result.current.shareError).toContain("chưa phản hồi");
    });

    it("giáo viên rời phòng khi đang chờ: huỷ ngay", () => {
      lk.others = [{ identity: "me", isLocal: true }, { identity: "teacher-1" }];
      const onCancelShareRequest = vi.fn();
      const { result, rerender } = renderHook(() =>
        useRoomScreenShare({ isHost: false, hostId: "teacher-1", pendingShareRequest: true, onCancelShareRequest })
      );
      expect(onCancelShareRequest).not.toHaveBeenCalled();
      lk.others = [{ identity: "me", isLocal: true }];
      rerender();
      expect(onCancelShareRequest).toHaveBeenCalledTimes(1);
      expect(result.current.shareError).toContain("đã rời phòng");
    });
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
