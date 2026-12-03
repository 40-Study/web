import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ muted: true, speaking: false }));

vi.mock("@livekit/components-react", () => ({
  VideoTrack: ({ className }: { className?: string }) => <video data-testid="video-track" className={className} />,
  isTrackReference: (t: { publication?: unknown }) => !!t?.publication,
  useIsMuted: () => state.muted,
  useIsSpeaking: () => state.speaking,
}));

import { Track, type Participant } from "livekit-client";
import { ParticipantCard } from "./participant-card";

const person = (over: Partial<Participant> = {}) =>
  ({ identity: "u1", name: "Phạm Thị D", isLocal: false, ...over }) as unknown as Participant;

const cameraRef = (muted = false, track: unknown = {}) =>
  ({ participant: {}, source: Track.Source.Camera, publication: { isMuted: muted, track } }) as never;

beforeEach(() => {
  state.muted = true;
  state.speaking = false;
});

describe("ParticipantCard", () => {
  it("chưa có camera: avatar chữ cái đầu, tên và vai trò nằm trong thẻ", () => {
    render(<ParticipantCard participant={person()} size="lg" hostId="t1" />);
    const card = screen.getByTestId("participant-card");
    expect(within(card).getByText("Phạm Thị D")).toBeTruthy();
    expect(card.querySelector(".rl-avatar")?.textContent).toBeTruthy();
    expect(within(card).getByText("Học sinh")).toBeTruthy();
    expect(screen.queryByTestId("video-track")).toBeNull();
  });

  it("có camera đang bật: hiện video thay cho avatar", () => {
    render(<ParticipantCard participant={person()} trackRef={cameraRef()} size="md" />);
    expect(screen.getByTestId("video-track")).toBeTruthy();
    expect(document.querySelector(".rl-avatar")).toBeNull();
  });

  it("camera đã tắt (track muted) hoặc chưa có track: quay về avatar, cùng một thẻ", () => {
    const { rerender } = render(<ParticipantCard participant={person()} trackRef={cameraRef(true)} size="md" />);
    expect(screen.queryByTestId("video-track")).toBeNull();
    expect(document.querySelector(".rl-avatar")).toBeTruthy();
    rerender(<ParticipantCard participant={person()} trackRef={cameraRef(false, null)} size="md" />);
    expect(screen.queryByTestId("video-track")).toBeNull();
  });

  it("giáo viên có nhãn vai trò; chính mình có (Bạn)", () => {
    render(<ParticipantCard participant={person({ identity: "t1", name: "Cô Lan", isLocal: true })} size="sm" hostId="t1" />);
    expect(screen.getByText("Cô Lan (Bạn)")).toBeTruthy();
    expect(screen.getByText("Giáo viên")).toBeTruthy();
  });

  it("tên dài có tooltip đầy đủ và dùng lớp cắt chữ (không tràn khỏi thẻ)", () => {
    const longName = "Nguyễn Hoàng Phương Thảo Quỳnh Anh Trần Thị Minh Khuê";
    render(<ParticipantCard participant={person({ name: longName })} size="md" />);
    const name = screen.getByText(longName);
    expect(name.getAttribute("title")).toBe(longName);
    expect(name.className).toContain("rl-card__name");
  });

  it("trạng thái mic có nhãn truy cập", () => {
    state.muted = false;
    render(<ParticipantCard participant={person()} size="md" />);
    expect(screen.getByRole("img", { name: "Mic đang bật" })).toBeTruthy();
  });

  it("đang nói: đánh dấu viền", () => {
    state.speaking = true;
    render(<ParticipantCard participant={person()} size="md" />);
    expect(screen.getByTestId("participant-card").getAttribute("data-speaking")).toBe("true");
  });
});
