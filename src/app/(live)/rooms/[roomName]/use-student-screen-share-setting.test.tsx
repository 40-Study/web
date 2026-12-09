import { act, renderHook, waitFor } from "@testing-library/react";
import { EventEmitter } from "events";
import { RoomEvent } from "livekit-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const lk = vi.hoisted(() => ({ room: null as unknown }));
vi.mock("@livekit/components-react", () => ({ useRoomContext: () => lk.room }));
const setStudentScreenShare = vi.hoisted(() => vi.fn());
vi.mock("@/services/livestream.service", () => ({ livestreamService: { setStudentScreenShare } }));

import { useStudentScreenShareSetting } from "./use-student-screen-share-setting";

function makeRoom(metadata: string | undefined) {
  const room = new EventEmitter() as EventEmitter & { metadata?: string };
  room.metadata = metadata;
  return room;
}

describe("useStudentScreenShareSetting", () => {
  beforeEach(() => {
    setStudentScreenShare.mockReset();
  });

  it("người vào muộn đọc ngay trạng thái từ metadata phòng", () => {
    lk.room = makeRoom('{"is_screen_share_enabled":false}');
    const { result } = renderHook(() => useStudentScreenShareSetting("s1"));
    expect(result.current.enabled).toBe(false);
  });

  it("đổi theo sự kiện metadata phòng khi giáo viên bật/tắt", () => {
    const room = makeRoom("{}");
    lk.room = room;
    const { result } = renderHook(() => useStudentScreenShareSetting("s1"));
    expect(result.current.enabled).toBe(true);

    act(() => {
      room.metadata = '{"is_screen_share_enabled":false}';
      room.emit(RoomEvent.RoomMetadataChanged, room.metadata);
    });
    expect(result.current.enabled).toBe(false);

    act(() => {
      room.metadata = '{"is_screen_share_enabled":true}';
      room.emit(RoomEvent.RoomMetadataChanged, room.metadata);
    });
    expect(result.current.enabled).toBe(true);
  });

  it("setEnabled gọi REST rồi cập nhật cục bộ", async () => {
    lk.room = makeRoom("{}");
    setStudentScreenShare.mockResolvedValue(null);
    const { result } = renderHook(() => useStudentScreenShareSetting("s1"));
    let ok = false;
    await act(async () => {
      ok = await result.current.setEnabled(false);
    });
    expect(ok).toBe(true);
    expect(setStudentScreenShare).toHaveBeenCalledWith("s1", false);
    await waitFor(() => expect(result.current.enabled).toBe(false));
  });

  it("REST lỗi thì giữ nguyên trạng thái và trả false", async () => {
    lk.room = makeRoom("{}");
    setStudentScreenShare.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useStudentScreenShareSetting("s1"));
    let ok = true;
    await act(async () => {
      ok = await result.current.setEnabled(false);
    });
    expect(ok).toBe(false);
    expect(result.current.enabled).toBe(true);
  });

  it("không có sessionId thì không gọi REST", async () => {
    lk.room = makeRoom("{}");
    const { result } = renderHook(() => useStudentScreenShareSetting(undefined));
    let ok = true;
    await act(async () => {
      ok = await result.current.setEnabled(false);
    });
    expect(ok).toBe(false);
    expect(setStudentScreenShare).not.toHaveBeenCalled();
  });
});
