import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const share = vi.hoisted(() => ({
  value: { isScreenSharing: false, shareError: null as string | null, studentShareBlocked: false, hostInRoom: true, participantCount: 3, handleScreenShareClick: vi.fn() },
}));
const setting = vi.hoisted(() => ({ value: { enabled: true, pending: false, setEnabled: vi.fn() } }));

vi.mock("@livekit/components-react", () => ({
  useTrackToggle: () => ({ enabled: true, pending: false, toggle: vi.fn() }),
  useConnectionState: () => "connected",
}));
vi.mock("./use-room-screen-share", async (orig) => ({ ...(await orig<object>()), useRoomScreenShare: () => share.value }));
vi.mock("./use-student-screen-share-setting", () => ({ useStudentScreenShareSetting: () => setting.value }));

import { RoomActionBar } from "./room-action-bar";

const TOGGLE = "Cho phép học viên chia sẻ màn hình";
const DISABLED_MESSAGE = "Giáo viên đã tắt chia sẻ màn hình cho học viên";

beforeEach(() => {
  share.value = { isScreenSharing: false, shareError: null, studentShareBlocked: false, hostInRoom: true, participantCount: 3, handleScreenShareClick: vi.fn() };
  setting.value = { enabled: true, pending: false, setEnabled: vi.fn().mockResolvedValue(true) };
});

describe("RoomActionBar: cài đặt chia sẻ màn hình của học viên", () => {
  it("học viên bị tắt: nút chia sẻ khoá và tooltip nói rõ lý do", () => {
    share.value.studentShareBlocked = true;
    render(<RoomActionBar isHost={false} hostId="t1" sessionId="s1" />);
    const button = screen.getByRole("button", { name: DISABLED_MESSAGE }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.title).toBe(DISABLED_MESSAGE);
    expect(screen.queryByRole("button", { name: TOGGLE })).toBeNull();
  });

  it("học viên bình thường: nút xin chia sẻ dùng được, không có công tắc của giáo viên", () => {
    render(<RoomActionBar isHost={false} hostId="t1" sessionId="s1" />);
    expect((screen.getByRole("button", { name: "Xin chia sẻ màn hình" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("button", { name: TOGGLE })).toBeNull();
  });

  it("học viên đang chia sẻ khi bị tắt vẫn bấm dừng được", () => {
    share.value.studentShareBlocked = true;
    share.value.isScreenSharing = true;
    render(<RoomActionBar isHost={false} hostId="t1" sessionId="s1" />);
    expect((screen.getByRole("button", { name: "Dừng chia sẻ màn hình" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("giáo viên: công tắc đang bật, bấm thì gọi tắt và báo lỗi nếu REST thất bại", async () => {
    setting.value.setEnabled = vi.fn().mockResolvedValue(false);
    render(<RoomActionBar isHost canManage hostId="t1" sessionId="s1" />);
    const toggle = screen.getByRole("button", { name: TOGGLE });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.textContent).toContain("bật");

    fireEvent.click(toggle);
    expect(setting.value.setEnabled).toHaveBeenCalledWith(false);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Không thể bật/tắt chia sẻ màn hình của học viên"));
  });

  it("giáo viên: đang tắt thì công tắc hiện tắt và bấm sẽ bật lại", () => {
    setting.value.enabled = false;
    render(<RoomActionBar isHost canManage hostId="t1" sessionId="s1" />);
    const toggle = screen.getByRole("button", { name: TOGGLE });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.textContent).toContain("tắt");
    fireEvent.click(toggle);
    expect(setting.value.setEnabled).toHaveBeenCalledWith(true);
  });

  it("giáo viên: nút chia sẻ của chính họ không bị khoá dù cờ tắt", () => {
    setting.value.enabled = false;
    render(<RoomActionBar isHost canManage hostId="t1" sessionId="s1" />);
    expect((screen.getByRole("button", { name: "Chia sẻ màn hình" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
