import { act, renderHook } from "@testing-library/react";
import { LocalParticipant, Track, type LocalTrackPublication } from "livekit-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const lk = vi.hoisted(() => ({ participant: null as unknown, others: [] as { identity: string; isLocal?: boolean }[] }));
vi.mock("@livekit/components-react", () => ({
  useLocalParticipant: () => ({ localParticipant: lk.participant }),
  useParticipants: () => lk.others,
}));

import { STUDENT_SHARE_DISABLED_MESSAGE, useRoomScreenShare } from "./use-room-screen-share";

function makeParticipant(sharing = false) {
  const p = Object.create(LocalParticipant.prototype) as LocalParticipant;
  vi.spyOn(p, "getTrackPublication").mockImplementation(((source: Track.Source) =>
    sharing && source === Track.Source.ScreenShare ? ({ isMuted: false } as LocalTrackPublication) : undefined) as LocalParticipant["getTrackPublication"]);
  const setScreenShareEnabled = vi.fn(async () => undefined);
  p.setScreenShareEnabled = setScreenShareEnabled as unknown as LocalParticipant["setScreenShareEnabled"];
  return { p, setScreenShareEnabled };
}

describe("useRoomScreenShare khi giáo viên tắt chia sẻ của học viên", () => {
  let ctx: ReturnType<typeof makeParticipant>;
  beforeEach(() => {
    ctx = makeParticipant();
    lk.participant = ctx.p;
    lk.others = [{ identity: "me", isLocal: true }, { identity: "teacher-1" }];
  });

  it("học viên: studentShareBlocked, bấm nút không xin phép cũng không bật chia sẻ", async () => {
    const onRequestShare = vi.fn();
    const { result } = renderHook(() =>
      useRoomScreenShare({ isHost: false, hostId: "teacher-1", studentShareEnabled: false, onRequestShare })
    );
    expect(result.current.studentShareBlocked).toBe(true);
    await act(async () => {
      await result.current.handleScreenShareClick();
    });
    expect(onRequestShare).not.toHaveBeenCalled();
    expect(ctx.setScreenShareEnabled).not.toHaveBeenCalled();
  });

  it("mặc định (không truyền cờ) là bật: học viên vẫn xin được", async () => {
    const onRequestShare = vi.fn();
    const { result } = renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1", onRequestShare }));
    expect(result.current.studentShareBlocked).toBe(false);
    await act(async () => {
      await result.current.handleScreenShareClick();
    });
    expect(onRequestShare).toHaveBeenCalledTimes(1);
  });

  it("yêu cầu đang chờ bị huỷ ngay lúc giáo viên tắt, kèm lý do", () => {
    const onCancelShareRequest = vi.fn();
    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useRoomScreenShare({ isHost: false, hostId: "teacher-1", studentShareEnabled: enabled, pendingShareRequest: true, onCancelShareRequest }),
      { initialProps: { enabled: true } }
    );
    expect(onCancelShareRequest).not.toHaveBeenCalled();
    rerender({ enabled: false });
    expect(onCancelShareRequest).toHaveBeenCalledTimes(1);
    expect(result.current.shareError).toBe(STUDENT_SHARE_DISABLED_MESSAGE);
  });

  it("duyệt tới sau khi đã tắt: không bật chia sẻ, chỉ đóng cờ shareApproved", () => {
    const onShareStarted = vi.fn();
    renderHook(() =>
      useRoomScreenShare({ isHost: false, hostId: "teacher-1", studentShareEnabled: false, shareApproved: true, onShareStarted })
    );
    expect(onShareStarted).toHaveBeenCalledTimes(1);
    expect(ctx.setScreenShareEnabled).not.toHaveBeenCalled();
  });

  it("học viên đang chia sẻ vẫn bấm dừng được khi cờ tắt", async () => {
    ctx = makeParticipant(true);
    lk.participant = ctx.p;
    const { result } = renderHook(() => useRoomScreenShare({ isHost: false, hostId: "teacher-1", studentShareEnabled: false }));
    await act(async () => {
      await result.current.handleScreenShareClick();
    });
    expect(ctx.setScreenShareEnabled).toHaveBeenCalledWith(false);
  });

  it("host và đồng giảng viên không bị cờ này chặn", async () => {
    for (const opts of [{ isHost: true }, { isHost: false, canManage: true }]) {
      ctx = makeParticipant();
      lk.participant = ctx.p;
      const { result } = renderHook(() => useRoomScreenShare({ ...opts, hostId: "teacher-1", studentShareEnabled: false }));
      expect(result.current.studentShareBlocked).toBe(false);
      await act(async () => {
        await result.current.handleScreenShareClick();
      });
      expect(ctx.setScreenShareEnabled).toHaveBeenCalledWith(true);
    }
  });
});
