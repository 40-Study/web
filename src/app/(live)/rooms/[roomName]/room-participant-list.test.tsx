import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  local: { identity: "teacher", name: "Cô giáo", isMicrophoneEnabled: true, isCameraEnabled: true },
  remote: { identity: "student", name: "Học sinh", isMicrophoneEnabled: true, isCameraEnabled: true },
  mute: vi.fn(),
  kick: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  remoteAttributes: {} as Record<string, string>,
}));
vi.mock("@livekit/components-react", () => ({
  useLocalParticipant: () => ({ localParticipant: state.local }),
  useParticipants: () => [state.local, { ...state.remote, attributes: state.remoteAttributes }],
}));
vi.mock("@/services/livestream-classroom.service", () => ({
  livestreamClassroomService: {
    muteParticipant: (...args: unknown[]) => state.mute(...args),
    kickParticipant: (...args: unknown[]) => state.kick(...args),
  },
}));
vi.mock("sonner", () => ({ toast: { success: (...a: unknown[]) => state.toastSuccess(...a), error: (...a: unknown[]) => state.toastError(...a) } }));

import { RoomParticipantList } from "./room-participant-list";

beforeEach(() => {
  state.mute.mockReset().mockResolvedValue({});
  state.kick.mockReset().mockResolvedValue({});
  state.toastSuccess.mockReset();
  state.toastError.mockReset();
  state.remote.isCameraEnabled = true;
  state.remote.isMicrophoneEnabled = true;
  state.remoteAttributes = {};
});

describe("RoomParticipantList media moderation", () => {
  it.each(["microphone", "camera"] as const)("teacher turns off only selected %s", async (source) => {
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" canModerate />);
    fireEvent.click(screen.getByRole("button", { name: source === "camera" ? "Tắt camera của Học sinh" : "Tắt micro của Học sinh" }));
    await waitFor(() => expect(state.mute).toHaveBeenCalledWith("session", "student", source));
    expect(screen.queryByRole("button", { name: /của Cô giáo/ })).toBeNull();
    expect(state.mute).toHaveBeenCalledTimes(1);
  });

  it("student cannot moderate other participants", () => {
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" />);
    expect(screen.queryByRole("button", { name: /Tắt (camera|micro) của/ })).toBeNull();
  });

  it("camera already off cannot be switched on remotely", () => {
    state.remote.isCameraEnabled = false;
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" canModerate />);
    expect((screen.getByRole("button", { name: "Tắt camera của Học sinh" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: /Bật camera/ })).toBeNull();
  });

  it("reports a failed moderation request", async () => {
    state.mute.mockRejectedValue(new Error("unavailable"));
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" canModerate />);
    fireEvent.click(screen.getByRole("button", { name: "Tắt micro của Học sinh" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("co-teacher (manager attribute) is labelled as teacher and cannot be muted by another teacher", () => {
    state.remoteAttributes = { manager: "true" };
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" canModerate />);
    expect(screen.queryByRole("button", { name: /Tắt (camera|micro) của Học sinh/ })).toBeNull();
    expect(screen.getAllByText("Giáo viên")).toHaveLength(2);
  });
});

describe("RoomParticipantList mời ra khỏi lớp", () => {
  const kickButton = () => screen.queryByRole("button", { name: "Mời Học sinh ra khỏi lớp" });

  it("hỏi xác nhận trước, chỉ gọi API khi xác nhận rồi báo bằng toast", async () => {
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" canModerate />);
    fireEvent.click(kickButton()!);
    expect(await screen.findByRole("alertdialog")).toBeTruthy();
    expect(state.kick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Mời ra khỏi lớp" }));
    await waitFor(() => expect(state.kick).toHaveBeenCalledWith("session", "student"));
    await waitFor(() => expect(state.toastSuccess).toHaveBeenCalledWith("Đã mời Học sinh ra khỏi lớp."));
  });

  it("huỷ hộp xác nhận thì không gọi API", async () => {
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" canModerate />);
    fireEvent.click(kickButton()!);
    fireEvent.click(await screen.findByRole("button", { name: "Huỷ" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(state.kick).not.toHaveBeenCalled();
  });

  it("báo lỗi bằng toast khi backend từ chối", async () => {
    state.kick.mockRejectedValue(new Error("unavailable"));
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" canModerate />);
    fireEvent.click(kickButton()!);
    fireEvent.click(await screen.findByRole("button", { name: "Mời ra khỏi lớp" }));
    await waitFor(() => expect(state.toastError).toHaveBeenCalledTimes(1));
    expect(state.toastSuccess).not.toHaveBeenCalled();
  });

  it("không hiện cho học sinh, cho chính mình hay cho giáo viên khác", () => {
    const { unmount } = render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" />);
    expect(screen.queryByRole("button", { name: /ra khỏi lớp/ })).toBeNull();
    unmount();
    state.remoteAttributes = { manager: "true" };
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" canModerate />);
    expect(screen.queryByRole("button", { name: /ra khỏi lớp/ })).toBeNull();
  });

  it("không hiện cho host khi người xem là đồng giảng viên", () => {
    state.local = { ...state.local, identity: "co-teacher", name: "Trợ giảng" };
    state.remote = { ...state.remote, identity: "teacher", name: "Cô giáo" };
    render(<RoomParticipantList onClose={vi.fn()} hostId="teacher" sessionId="session" canModerate />);
    expect(screen.queryByRole("button", { name: /Mời .* ra khỏi lớp/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Mời Trợ giảng/ })).toBeNull();
  });
});
