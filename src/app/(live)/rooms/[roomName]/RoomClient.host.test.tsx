import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Bug "host vào phòng bị hiện giao diện học sinh": host chỉ được xác định qua GET /livestream/:id — gọi đó lỗi (ngrok,
 * LiveKit chậm) là host thành học sinh kèm thông báo lỗi, không thử lại. Giờ: host_id lấy từ lúc vào phòng
 * (initialHostId), GET chi tiết thử lại, và thông báo lỗi có nút "Thử lại".
 */
const video = vi.hoisted(() => ({
  isHost: undefined as boolean | undefined,
  hostId: undefined as string | undefined,
  whiteboardLocked: undefined as boolean | undefined,
  canManage: undefined as boolean | undefined,
  // Mọi giá trị isHost từng render — để chứng minh host không bao giờ bị lật sang học sinh.
  isHostHistory: [] as Array<boolean | undefined>,
}));
const apiGet = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get: apiGet, post: vi.fn() } };
});
// Giãn cách thử lại thật là 1s/2s; test rút còn 1ms để không phải chờ.
vi.mock("./retry-with-backoff", async () => {
  const actual = await vi.importActual<typeof import("./retry-with-backoff")>("./retry-with-backoff");
  return { ...actual, SESSION_DETAIL_RETRY_DELAYS_MS: [1, 1] };
});
vi.mock("@/services/livestream.service", () => ({ livestreamService: {} }));
vi.mock("@/lib/meet/use-is-mobile", () => ({ useIsMobile: () => false }));
vi.mock("./tabs/VideoTab", () => ({
  default: ({ isHost, hostId, whiteboardLocked, canManage }: { isHost?: boolean; hostId?: string; whiteboardLocked?: boolean; canManage?: boolean }) => {
    video.canManage = canManage;
    video.isHost = isHost;
    video.hostId = hostId;
    video.whiteboardLocked = whiteboardLocked;
    video.isHostHistory.push(isHost);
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

import { MeetApiError, MeetNetworkError } from "@/lib/meet/api";
import RoomClient from "./RoomClient";

let detailCalls = 0;
let detailSignals: Array<AbortSignal | undefined> = [];
function mockDetail(impl: () => Promise<unknown>) {
  detailCalls = 0;
  detailSignals = [];
  apiGet.mockImplementation((url: string, options?: { signal?: AbortSignal }) => {
    if (url === "/livestream/s1") {
      detailCalls++;
      detailSignals.push(options?.signal);
      return impl();
    }
    return Promise.resolve({ data: [] });
  });
}

function renderRoom(props: { userId: string; initialHostId?: string | null; initialCanManage?: boolean }) {
  return render(
    <RoomClient
      sessionId="s1"
      token="t"
      serverUrl="wss://x"
      livekitRoomName="r"
      initialUser={{ id: props.userId, name: "U" }}
      initialHostId={props.initialHostId}
      initialCanManage={props.initialCanManage}
    />,
  );
}

describe("RoomClient — xác định host", () => {
  beforeEach(() => {
    video.isHost = undefined;
    video.hostId = undefined;
    video.whiteboardLocked = undefined;
    video.isHostHistory = [];
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    apiGet.mockReset();
  });

  it("có host_id từ lúc vào phòng: host thấy giao diện host ngay; hết lượt thử chỉ báo thiếu thông tin buổi học", async () => {
    mockDetail(() => Promise.reject(new MeetApiError(504, "gateway timeout")));
    renderRoom({ userId: "teacher1", initialHostId: "teacher1" });

    expect(video.isHost).toBe(true);
    expect(video.hostId).toBe("teacher1");

    const alert = await screen.findByRole("alert");
    // Tổng 3 lần gọi, rồi thôi.
    expect(detailCalls).toBe(3);
    expect(alert.textContent).toContain("Không tải được thông tin buổi học");
    expect(alert.textContent).not.toContain("Không thể xác định giáo viên");
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
    expect(video.isHostHistory.every((v) => v === true)).toBe(true);
  });

  it("bảng vẽ: chi tiết thành công thì lấy trạng thái khoá từ server; hết lượt thử thì giữ khoá (fail closed)", async () => {
    mockDetail(() => Promise.resolve({ data: { host_id: "teacher1", settings: JSON.stringify({ whiteboard_locked: false }) } }));
    const first = renderRoom({ userId: "student1", initialHostId: "teacher1" });
    expect(video.whiteboardLocked).toBe(true);
    await waitFor(() => expect(video.whiteboardLocked).toBe(false));
    first.unmount();

    mockDetail(() => Promise.reject(new MeetApiError(502, "bad gateway")));
    renderRoom({ userId: "student1", initialHostId: "teacher1" });
    await screen.findByRole("alert");
    expect(detailCalls).toBe(3);
    expect(video.whiteboardLocked).toBe(true);
  });

  it("đồng giảng viên (server báo can_manage): không phải host nhưng được khoá bảng và tắt mic/camera học sinh; học sinh thì không", () => {
    mockDetail(() => Promise.resolve({ data: { host_id: "teacher1" } }));
    const coTeacher = renderRoom({ userId: "teacher2", initialHostId: "teacher1", initialCanManage: true });
    expect(video.isHost).toBe(false);
    expect(video.canManage).toBe(true);
    coTeacher.unmount();

    renderRoom({ userId: "student1", initialHostId: "teacher1" });
    expect(video.canManage).toBe(false);
  });

  it("host đã biết, bấm Thử lại: trong lúc tải lại vẫn là host, không lật sang học sinh", async () => {
    let fail = true;
    let resolvePending: ((v: unknown) => void) | undefined;
    mockDetail(() =>
      fail ? Promise.reject(new MeetApiError(503, "unavailable")) : new Promise((r) => { resolvePending = r; }),
    );
    renderRoom({ userId: "teacher1", initialHostId: "teacher1" });
    await screen.findByRole("alert");

    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await waitFor(() => expect(detailCalls).toBe(4));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(video.isHost).toBe(true);

    resolvePending?.({ data: { host_id: "teacher1", title: "Buổi 1" } });
    await waitFor(() => expect(video.isHost).toBe(true));
    expect(video.isHostHistory.every((v) => v === true)).toBe(true);
  });

  it("học sinh có host_id của người khác: không phải host", async () => {
    mockDetail(() => Promise.resolve({ data: { host_id: "teacher1", title: "Buổi 1" } }));
    renderRoom({ userId: "student1", initialHostId: "teacher1" });

    expect(video.isHost).toBe(false);
    await waitFor(() => expect(detailCalls).toBe(1));
    expect(video.isHost).toBe(false);
  });

  it("chi tiết lỗi lần đầu rồi thành công khi thử lại: xác định được host, không báo lỗi", async () => {
    let n = 0;
    mockDetail(() => (++n < 3 ? Promise.reject(new MeetNetworkError(new TypeError("Failed to fetch"))) : Promise.resolve({ data: { host_id: "teacher1" } })));
    renderRoom({ userId: "teacher1" });

    await waitFor(() => expect(video.isHost).toBe(true));
    expect(detailCalls).toBe(3);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("không có host_id ban đầu và hết lượt thử: báo lỗi, bấm Thử lại thì tải lại và hết lỗi", async () => {
    let fail = true;
    mockDetail(() => (fail ? Promise.reject(new MeetApiError(502, "down")) : Promise.resolve({ data: { host_id: "teacher1" } })));
    renderRoom({ userId: "teacher1" });

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Không thể xác định giáo viên của buổi học");
    expect(detailCalls).toBe(3);
    expect(video.isHost).toBe(false);

    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    await waitFor(() => expect(video.isHost).toBe(true));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(detailCalls).toBe(4);
  });

  it("lỗi không đáng thử lại (403) thì không gọi lại", async () => {
    mockDetail(() => Promise.reject(new MeetApiError(403, "forbidden", "NOT_SESSION_MEMBER")));
    renderRoom({ userId: "teacher1" });
    await screen.findByRole("alert");
    expect(detailCalls).toBe(1);
  });

  it("truyền AbortSignal cho api.get; trả về muộn sau khi rời phòng thì không cập nhật gì", async () => {
    let resolveLate: ((v: unknown) => void) | undefined;
    mockDetail(() => new Promise((r) => { resolveLate = r; }));
    const { unmount } = renderRoom({ userId: "student1", initialHostId: "teacher1" });
    await waitFor(() => expect(detailCalls).toBe(1));
    const signal = detailSignals[0];
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);

    unmount();
    expect(signal?.aborted).toBe(true);
    const rendersAtUnmount = video.isHostHistory.length;
    resolveLate?.({ data: { host_id: "student1", settings: JSON.stringify({ whiteboard_locked: false }) } });
    await new Promise((r) => setTimeout(r, 20));
    expect(video.isHostHistory.length).toBe(rendersAtUnmount);
    expect(video.isHost).toBe(false);
    expect(video.whiteboardLocked).toBe(true);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("rời phòng khi đang chờ thử lại thì không gọi thêm", async () => {
    mockDetail(() => Promise.reject(new MeetApiError(502, "down")));
    const { unmount } = renderRoom({ userId: "teacher1" });
    await waitFor(() => expect(detailCalls).toBe(1));
    unmount();
    const callsAtUnmount = detailCalls;
    await new Promise((r) => setTimeout(r, 30));
    expect(detailCalls).toBe(callsAtUnmount);
  });
});
