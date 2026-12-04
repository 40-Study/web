import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Bug "host vào phòng bị hiện giao diện học sinh": host chỉ được xác định qua GET /livestream/:id — gọi đó lỗi (ngrok,
 * LiveKit chậm) là host thành học sinh kèm thông báo lỗi, không thử lại. Giờ: host_id lấy từ lúc vào phòng
 * (initialHostId), GET chi tiết thử lại, và thông báo lỗi có nút "Thử lại".
 */
const video = vi.hoisted(() => ({ isHost: undefined as boolean | undefined, hostId: undefined as string | undefined }));
const apiGet = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get: apiGet, post: vi.fn() } };
});
// Giãn cách thử lại thật là 1s/2s/4s; test rút còn 1ms để không phải chờ.
vi.mock("./retry-with-backoff", async () => {
  const actual = await vi.importActual<typeof import("./retry-with-backoff")>("./retry-with-backoff");
  return { ...actual, SESSION_DETAIL_RETRY_DELAYS_MS: [1, 1, 1] };
});
vi.mock("@/services/livestream.service", () => ({ livestreamService: {} }));
vi.mock("@/lib/meet/use-is-mobile", () => ({ useIsMobile: () => false }));
vi.mock("./tabs/VideoTab", () => ({
  default: ({ isHost, hostId }: { isHost?: boolean; hostId?: string }) => {
    video.isHost = isHost;
    video.hostId = hostId;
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

import RoomClient from "./RoomClient";

let detailCalls = 0;
function mockDetail(impl: () => Promise<unknown>) {
  detailCalls = 0;
  apiGet.mockImplementation((url: string) => {
    if (url === "/livestream/s1") {
      detailCalls++;
      return impl();
    }
    return Promise.resolve({ data: [] });
  });
}

function renderRoom(props: { userId: string; initialHostId?: string | null }) {
  return render(
    <RoomClient
      sessionId="s1"
      token="t"
      serverUrl="wss://x"
      livekitRoomName="r"
      initialUser={{ id: props.userId, name: "U" }}
      initialHostId={props.initialHostId}
    />,
  );
}

describe("RoomClient — xác định host", () => {
  beforeEach(() => {
    video.isHost = undefined;
    video.hostId = undefined;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    apiGet.mockReset();
  });

  it("có host_id từ lúc vào phòng: host thấy giao diện host ngay, chi tiết lỗi cũng không báo lỗi", async () => {
    mockDetail(() => Promise.reject(new Error("ngrok timeout")));
    renderRoom({ userId: "teacher1", initialHostId: "teacher1" });

    expect(video.isHost).toBe(true);
    expect(video.hostId).toBe("teacher1");
    // 1 lần đầu + 3 lần thử lại, rồi thôi.
    await waitFor(() => expect(detailCalls).toBe(4));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(video.isHost).toBe(true);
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
    mockDetail(() => (++n < 3 ? Promise.reject(new Error("net")) : Promise.resolve({ data: { host_id: "teacher1" } })));
    renderRoom({ userId: "teacher1" });

    await waitFor(() => expect(video.isHost).toBe(true));
    expect(detailCalls).toBe(3);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("không có host_id ban đầu và hết lượt thử: báo lỗi, bấm Thử lại thì tải lại và hết lỗi", async () => {
    let fail = true;
    mockDetail(() => (fail ? Promise.reject(new Error("down")) : Promise.resolve({ data: { host_id: "teacher1" } })));
    renderRoom({ userId: "teacher1" });

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Không thể xác định giáo viên của buổi học");
    expect(detailCalls).toBe(4);
    expect(video.isHost).toBe(false);

    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    await waitFor(() => expect(video.isHost).toBe(true));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(detailCalls).toBe(5);
  });

  it("rời phòng khi đang chờ thử lại thì không gọi thêm", async () => {
    mockDetail(() => Promise.reject(new Error("down")));
    const { unmount } = renderRoom({ userId: "teacher1" });
    await waitFor(() => expect(detailCalls).toBe(1));
    unmount();
    const callsAtUnmount = detailCalls;
    await new Promise((r) => setTimeout(r, 30));
    expect(detailCalls).toBe(callsAtUnmount);
  });
});
