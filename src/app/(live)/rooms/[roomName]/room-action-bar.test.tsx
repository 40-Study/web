import { fireEvent, render, screen } from "@testing-library/react";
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
const toggles = vi.hoisted(() => ({ mic: true, cam: false }));

vi.mock("@livekit/components-react", () => ({
  useTrackToggle: ({ source }: { source: string }) => ({
    enabled: source === "microphone" ? toggles.mic : toggles.cam,
    pending: false,
    toggle: vi.fn(),
  }),
}));
vi.mock("./use-room-screen-share", () => ({ useRoomScreenShare: () => share.value }));

import { RoomActionBar, type RoomActionBarProps } from "./room-action-bar";

function renderBar(props: Partial<RoomActionBarProps> = {}) {
  return render(<RoomActionBar onLeave={vi.fn()} onDirectLeave={vi.fn()} onToggleHand={vi.fn()} onParticipantsClick={vi.fn()} {...props} />);
}

beforeEach(() => {
  share.value = { isScreenSharing: false, shareError: null, hostInRoom: true, participantCount: 3, handleScreenShareClick: vi.fn() };
  toggles.mic = true;
  toggles.cam = false;
});

describe("RoomActionBar", () => {
  it("học sinh không có nút mic/camera (quyền publish bị cấm) nhưng có chia sẻ, giơ tay, người tham gia, rời phòng", () => {
    renderBar({ isHost: false, hostId: "t1" });
    expect(screen.queryByRole("button", { name: /micro/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /camera/i })).toBeNull();
    for (const name of ["Xin chia sẻ màn hình", "Giơ tay", "Người tham gia (3)", "Xin rời phòng"]) {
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
});
