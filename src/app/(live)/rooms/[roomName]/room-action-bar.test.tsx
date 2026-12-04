import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const share = vi.hoisted(() => ({
  value: {
    isScreenSharing: false,
    shareError: null as string | null,
    hostInRoom: true,
    participantCount: 3,
    handleScreenShareClick: vi.fn(),
  },
}));
const dataChannel = vi.hoisted(() => ({ handlers: {} as Record<string, (msg: { payload: Uint8Array; from?: unknown }) => void> }));
const toggles = vi.hoisted(() => ({ mic: true, cam: false, state: "connected", pending: false, toggle: vi.fn(), lastOnDeviceError: undefined as ((e: Error) => void) | undefined }));

vi.mock("@livekit/components-react", () => ({
  useTrackToggle: ({ source, onDeviceError }: { source: string; onDeviceError?: (e: Error) => void }) => {
    toggles.lastOnDeviceError = onDeviceError;
    return { enabled: source === "microphone" ? toggles.mic : toggles.cam, pending: toggles.pending, toggle: toggles.toggle };
  },
  useConnectionState: () => toggles.state,
  useDataChannel: (topic: string, onMessage: (msg: { payload: Uint8Array; from?: unknown }) => void) => {
    dataChannel.handlers[topic] = onMessage;
    return {};
  },
}));
vi.mock("./use-room-screen-share", () => ({ useRoomScreenShare: () => share.value }));

import { MIC_MUTED_BY_TEACHER_NOTICE, RoomActionBar, type RoomActionBarProps } from "./room-action-bar";

function renderBar(props: Partial<RoomActionBarProps> = {}) {
  return render(<RoomActionBar onLeave={vi.fn()} onDirectLeave={vi.fn()} onToggleHand={vi.fn()} onParticipantsClick={vi.fn()} {...props} />);
}

beforeEach(() => {
  share.value = { isScreenSharing: false, shareError: null, hostInRoom: true, participantCount: 3, handleScreenShareClick: vi.fn() };
  toggles.mic = true;
  toggles.cam = false;
  toggles.state = "connected";
  toggles.pending = false;
  toggles.toggle = vi.fn();
  toggles.lastOnDeviceError = undefined;
  dataChannel.handlers = {};
});

describe("RoomActionBar", () => {
  it("học sinh tự bật/tắt mic, camera (quyết định 05/12) và vẫn xin chia sẻ màn hình, giơ tay, người tham gia, rời phòng", () => {
    renderBar({ isHost: false, hostId: "t1" });
    for (const name of ["Tắt micro", "Bật camera", "Xin chia sẻ màn hình", "Giơ tay", "Người tham gia (3)", "Xin rời phòng"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
  });

  it("giáo viên: mic/camera nói rõ trạng thái bật hay tắt bằng chữ và aria-pressed", () => {
    renderBar({ isHost: true });
    const mic = screen.getByRole("button", { name: "Tắt micro" });
    expect(mic.getAttribute("aria-pressed")).toBe("true");
    expect(mic.textContent).toContain("Mic bật");
    const cam = screen.getByRole("button", { name: "Bật camera" });
    expect(cam.getAttribute("aria-pressed")).toBe("false");
    expect(cam.textContent).toContain("Cam tắt");
    expect(cam.getAttribute("data-tone")).toBe("off");
  });

  it("nhãn chia sẻ đổi theo trạng thái: xin phép, đang chờ, đang chia sẻ", () => {
    const { rerender } = renderBar({ isHost: false, hostId: "t1" });
    expect(screen.getByText("Xin chia sẻ")).toBeTruthy();

    rerender(<RoomActionBar isHost={false} hostId="t1" pendingShareRequest />);
    const pending = screen.getByRole("button", { name: "Đang chờ giáo viên cho phép..." });
    expect((pending as HTMLButtonElement).disabled).toBe(true);

    share.value = { ...share.value, isScreenSharing: true };
    rerender(<RoomActionBar isHost={false} hostId="t1" />);
    const stop = screen.getByRole("button", { name: "Dừng chia sẻ màn hình" });
    expect(stop.getAttribute("aria-pressed")).toBe("true");
  });

  it("học sinh khi chưa có giáo viên trong phòng được chia sẻ và rời thẳng", () => {
    share.value = { ...share.value, hostInRoom: false };
    const onDirectLeave = vi.fn();
    const onLeave = vi.fn();
    renderBar({ isHost: false, hostId: "t1", onDirectLeave, onLeave });
    expect(screen.getByRole("button", { name: "Chia sẻ màn hình" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rời phòng" }));
    expect(onDirectLeave).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("có giáo viên: học sinh bấm rời phòng là xin phép (không rời thẳng)", () => {
    const onDirectLeave = vi.fn();
    const onLeave = vi.fn();
    renderBar({ isHost: false, hostId: "t1", onDirectLeave, onLeave });
    fireEvent.click(screen.getByRole("button", { name: "Xin rời phòng" }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onDirectLeave).not.toHaveBeenCalled();
  });

  it("giơ tay và danh sách người tham gia phản ánh trạng thái đang mở", () => {
    renderBar({ handRaised: true, showParticipants: true });
    expect(screen.getByRole("button", { name: "Hạ tay" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Người tham gia (3)" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("hiện lỗi chia sẻ màn hình dạng thông báo khẩn", () => {
    share.value = { ...share.value, shareError: "Không thể bật chia sẻ màn hình. Vui lòng thử lại." };
    renderBar();
    expect(screen.getByRole("alert").textContent).toContain("Không thể bật chia sẻ màn hình");
  });

  it("là thanh công cụ có tên truy cập", () => {
    renderBar();
    expect(screen.getByRole("toolbar", { name: "Điều khiển buổi học" })).toBeTruthy();
  });

  it("host with an end-session handler: 'Rời phòng' asks first; leaving only goes through onDirectLeave", async () => {
    const onDirectLeave = vi.fn();
    const onEndSession = vi.fn().mockResolvedValue(undefined);
    renderBar({ isHost: true, onDirectLeave, onEndSession });
    fireEvent.click(screen.getByRole("button", { name: "Rời phòng" }));
    expect(onDirectLeave).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Chỉ rời phòng" }));
    expect(onDirectLeave).toHaveBeenCalledTimes(1);
    expect(onEndSession).not.toHaveBeenCalled();
  });

  it("host ending the session leaves afterwards", async () => {
    const onDirectLeave = vi.fn();
    const onEndSession = vi.fn().mockResolvedValue(undefined);
    renderBar({ isHost: true, onDirectLeave, onEndSession });
    fireEvent.click(screen.getByRole("button", { name: "Rời phòng" }));
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi học" }));
    await waitFor(() => expect(onDirectLeave).toHaveBeenCalledTimes(1));
    expect(onEndSession).toHaveBeenCalledTimes(1);
  });

  it("student keeps the one-click leave: no dialog, even when no host is in the room", () => {
    share.value = { ...share.value, hostInRoom: false };
    const onDirectLeave = vi.fn();
    renderBar({ isHost: false, hostId: "t1", onDirectLeave, onEndSession: vi.fn() });
    fireEvent.click(screen.getByRole("button", { name: "Rời phòng" }));
    expect(onDirectLeave).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("mic/camera bị khoá kèm vòng xoay cho tới khi phòng kết nối; kết nối xong thì bấm được", () => {
    toggles.state = "connecting";
    const { rerender } = renderBar({ isHost: true });
    const mic = screen.getByRole("button", { name: /Đang kết nối phòng, chưa dùng được micro/ }) as HTMLButtonElement;
    expect(mic.disabled).toBe(true);
    expect(mic.querySelector(".animate-spin")).toBeTruthy();
    fireEvent.click(mic);
    expect(toggles.toggle).not.toHaveBeenCalled();

    toggles.state = "connected";
    rerender(<RoomActionBar isHost onLeave={vi.fn()} onDirectLeave={vi.fn()} onToggleHand={vi.fn()} onParticipantsClick={vi.fn()} />);
    const ready = screen.getByRole("button", { name: "Tắt micro" }) as HTMLButtonElement;
    expect(ready.disabled).toBe(false);
    fireEvent.click(ready);
    expect(toggles.toggle).toHaveBeenCalledTimes(1);
  });

  it("đang bật/tắt (pending): nút khoá kèm vòng xoay", () => {
    toggles.pending = true;
    renderBar({ isHost: true });
    expect((screen.getByRole("button", { name: "Tắt micro" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("lỗi bật thiết bị được báo ra thay vì im lặng", async () => {
    renderBar({ isHost: true });
    act(() => toggles.lastOnDeviceError?.(new Error("Permission denied")));
    expect((await screen.findByRole("alert")).textContent).toContain("Không bật được camera: Permission denied");
  });

  it("thông báo lỗi thiết bị tự tắt sau một lúc", () => {
    vi.useFakeTimers();
    try {
      renderBar({ isHost: true });
      act(() => toggles.lastOnDeviceError?.(new Error("Permission denied")));
      expect(screen.getByRole("alert")).toBeTruthy();
      act(() => { vi.advanceTimersByTime(8100); });
      expect(screen.queryByRole("alert")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("thông báo lỗi thiết bị tắt ngay khi bật/tắt thành công lần sau", async () => {
    renderBar({ isHost: true });
    act(() => toggles.lastOnDeviceError?.(new Error("Permission denied")));
    expect(screen.getByRole("alert")).toBeTruthy();
    toggles.toggle.mockResolvedValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Tắt micro" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("bật/tắt thất bại (không có kết quả) thì không xoá thông báo lỗi", async () => {
    renderBar({ isHost: true });
    act(() => toggles.lastOnDeviceError?.(new Error("Permission denied")));
    toggles.toggle.mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Tắt micro" }));
    await Promise.resolve();
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  describe("bị giáo viên tắt mic", () => {
    const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

    it("gói mic_muted do server gửi (không có người gửi) hiện thông báo cho học sinh", () => {
      renderBar({ isHost: false, hostId: "t1" });
      act(() => dataChannel.handlers.moderation?.({ payload: encode({ type: "mic_muted" }) }));
      expect(screen.getByRole("alert").textContent).toBe(MIC_MUTED_BY_TEACHER_NOTICE);
    });

    it("bỏ qua gói giả mạo do một người trong phòng gửi lên topic moderation", () => {
      renderBar({ isHost: false, hostId: "t1" });
      act(() => dataChannel.handlers.moderation?.({ payload: encode({ type: "mic_muted" }), from: { identity: "hs2" } }));
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("bỏ qua gói không đọc được hoặc loại khác", () => {
      renderBar({ isHost: false, hostId: "t1" });
      act(() => dataChannel.handlers.moderation?.({ payload: new TextEncoder().encode("không phải json") }));
      act(() => dataChannel.handlers.moderation?.({ payload: encode({ type: "kick" }) }));
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });
});
