import { render, waitFor } from "@testing-library/react";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Host kết thúc buổi: chỉ 409 ERR_LIVE_ALREADY_ENDED coi là thành công; host rời phòng về lịch giảng dạy, người khác về trang
 * chủ. Buổi bị kết thúc từ nơi khác (gói session_ended / ROOM_DELETED): rời phòng, báo "Buổi học đã kết thúc", làm mới lịch.
 */
const video = vi.hoisted(() => ({
  onEndSession: undefined as undefined | (() => Promise<void>),
  onLeave: undefined as undefined | (() => void),
  onSessionEnded: undefined as undefined | (() => void),
}));
const mocks = vi.hoisted(() => ({ push: vi.fn(), end: vi.fn(), toastInfo: vi.fn(), invalidate: vi.fn() }));

vi.mock("sonner", () => ({ toast: { info: mocks.toastInfo, success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/query-client", () => ({ queryClient: { invalidateQueries: mocks.invalidate } }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn() } };
});
vi.mock("@/services/livestream.service", () => ({ livestreamService: { end: mocks.end } }));
vi.mock("@/lib/meet/use-is-mobile", () => ({ useIsMobile: () => false }));
vi.mock("./tabs/VideoTab", () => ({
  default: (props: { onEndSession?: () => Promise<void>; onLeave?: () => void; onSessionEnded?: () => void }) => {
    video.onEndSession = props.onEndSession;
    video.onLeave = props.onLeave;
    video.onSessionEnded = props.onSessionEnded;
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
  mocks.toastInfo.mockReset();
  mocks.invalidate.mockReset();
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

  it("chỉ 409 ERR_LIVE_ALREADY_ENDED coi là thành công; 409 chưa bắt đầu và lỗi khác vẫn ném ra", async () => {
    renderRoom("teacher1");
    await waitFor(() => expect(video.onEndSession).toBeTruthy());
    mocks.end.mockRejectedValueOnce(new ApiError(409, "ERR_LIVE_ALREADY_ENDED", "already ended"));
    await expect(video.onEndSession!()).resolves.toBeUndefined();
    mocks.end.mockRejectedValueOnce(new ApiError(409, "ERR_LIVE_NOT_STARTED", "not started"));
    await expect(video.onEndSession!()).rejects.toThrow();
    mocks.end.mockRejectedValueOnce(new ApiError(409, "UNKNOWN", "conflict không mã"));
    await expect(video.onEndSession!()).rejects.toThrow();
    mocks.end.mockRejectedValueOnce(new ApiError(500, "UNKNOWN", "boom"));
    await expect(video.onEndSession!()).rejects.toThrow();
  });

  it("học viên nhận buổi kết thúc: báo một lần, làm mới lịch và buổi live, về trang chủ", async () => {
    renderRoom("student1");
    await waitFor(() => expect(video.onSessionEnded).toBeTruthy());
    act(() => video.onSessionEnded!());
    act(() => video.onSessionEnded!()); // ROOM_DELETED tới sau gói session_ended: không báo lại
    expect(mocks.toastInfo).toHaveBeenCalledTimes(1);
    expect(mocks.toastInfo).toHaveBeenCalledWith("Buổi học đã kết thúc");
    expect(mocks.push).toHaveBeenCalledTimes(1);
    expect(mocks.push).toHaveBeenLastCalledWith("/");
    expect(mocks.invalidate).toHaveBeenCalledWith({ queryKey: ["live-sessions"] });
    expect(mocks.invalidate).toHaveBeenCalledWith({ queryKey: ["class-schedules"] });
  });

  it("host tự bấm kết thúc: phòng bị xoá sau đó không báo thêm 'buổi đã kết thúc'", async () => {
    mocks.end.mockResolvedValue(null);
    renderRoom("teacher1");
    await waitFor(() => expect(video.onSessionEnded).toBeTruthy());
    await video.onEndSession!();
    act(() => video.onSessionEnded!());
    expect(mocks.toastInfo).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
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
