import { render, waitFor } from "@testing-library/react";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Host kết thúc buổi: 409 (đã kết thúc) coi là thành công; host rời phòng về lịch giảng dạy, người khác về trang chủ. */
const video = vi.hoisted(() => ({ onEndSession: undefined as undefined | (() => Promise<void>), onLeave: undefined as undefined | (() => void) }));
const mocks = vi.hoisted(() => ({ push: vi.fn(), end: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn() } };
});
vi.mock("@/services/livestream.service", () => ({ livestreamService: { end: mocks.end } }));
vi.mock("@/lib/meet/use-is-mobile", () => ({ useIsMobile: () => false }));
vi.mock("./tabs/VideoTab", () => ({
  default: (props: { onEndSession?: () => Promise<void>; onLeave?: () => void }) => {
    video.onEndSession = props.onEndSession;
    video.onLeave = props.onLeave;
    return null;
  },
}));
vi.mock("./tabs/WhiteboardTab", () => ({ default: () => null }));
vi.mock("./recording-controls", () => ({ RecordingControls: () => null }));
vi.mock("./tabs/SandboxTab", () => ({ default: () => null }));
vi.mock("./tabs/ChatTab", () => ({ default: () => null }));
vi.mock("./tabs/ExercisePanel", () => ({ default: () => null }));
vi.mock("./tabs/AssignmentWorkOverlay", () => ({ default: () => null }));
vi.mock("./tabs/SharedBoardPanel", () => ({ default: () => null, StudentMiniBoard: () => null }));
vi.mock("./tabs/HostTools", () => {
  const Null = () => null;
  return {
    TimerModal: Null, MinimizedTimer: Null, RandomPickerModal: Null, HandRaisedNotification: Null,
    LeaveRequestNotification: Null, ShareRequestNotification: Null, ResponseNotification: Null,
  };
});
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (s: { activeRole: string; roles: never[] }) => unknown) => selector({ activeRole: "TEACHER", roles: [] }),
}));

import { ApiError } from "@/lib/errors";
import RoomClient from "./RoomClient";

function renderRoom(userId: string) {
  render(
    <RoomClient sessionId="s1" token="t" serverUrl="wss://x" livekitRoomName="r" initialUser={{ id: userId, name: "U" }} initialHostId="teacher1" />
  );
}

beforeEach(() => {
  video.onEndSession = undefined;
  video.onLeave = undefined;
  mocks.push.mockReset();
  mocks.end.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("RoomClient — kết thúc buổi và rời phòng", () => {
  it("kết thúc buổi gọi API kết thúc của buổi live", async () => {
    mocks.end.mockResolvedValue(null);
    renderRoom("teacher1");
    await waitFor(() => expect(video.onEndSession).toBeTruthy());
    await video.onEndSession!();
    expect(mocks.end).toHaveBeenCalledWith("s1");
  });

  it("409 (đã kết thúc rồi) coi là thành công; lỗi khác vẫn ném ra", async () => {
    renderRoom("teacher1");
    await waitFor(() => expect(video.onEndSession).toBeTruthy());
    mocks.end.mockRejectedValueOnce(new ApiError(409, "ERR_CONFLICT", "already ended"));
    await expect(video.onEndSession!()).resolves.toBeUndefined();
    mocks.end.mockRejectedValueOnce(new ApiError(500, "UNKNOWN", "boom"));
    await expect(video.onEndSession!()).rejects.toThrow();
  });

  it("host rời phòng về lịch giảng dạy; học viên về trang chủ", async () => {
    renderRoom("teacher1");
    await waitFor(() => expect(video.onLeave).toBeTruthy());
    act(() => video.onLeave!());
    expect(mocks.push).toHaveBeenLastCalledWith("/teacher/schedule");
  });

  it("người không phải host rời phòng về trang chủ", async () => {
    renderRoom("student1");
    await waitFor(() => expect(video.onLeave).toBeTruthy());
    act(() => video.onLeave!());
    expect(mocks.push).toHaveBeenLastCalledWith("/");
  });
});
