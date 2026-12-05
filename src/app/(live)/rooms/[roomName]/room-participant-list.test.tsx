import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  local: { identity: "teacher", name: "Cô giáo", isMicrophoneEnabled: true, isCameraEnabled: true },
  remote: { identity: "student", name: "Học sinh", isMicrophoneEnabled: true, isCameraEnabled: true },
  mute: vi.fn(),
  remoteAttributes: {} as Record<string, string>,
}));
vi.mock("@livekit/components-react", () => ({
  useLocalParticipant: () => ({ localParticipant: state.local }),
  useParticipants: () => [state.local, { ...state.remote, attributes: state.remoteAttributes }],
}));
vi.mock("@/services/livestream-classroom.service", () => ({
  livestreamClassroomService: { muteParticipant: (...args: unknown[]) => state.mute(...args) },
}));

import { RoomParticipantList } from "./room-participant-list";

beforeEach(() => {
  state.mute.mockReset().mockResolvedValue({});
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
