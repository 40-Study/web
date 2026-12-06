import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mic = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn(), recording: false }));

vi.mock("@/hooks/use-study-microphone", () => ({
  useStudyMicrophone: () => ({
    recording: mic.recording,
    paused: false,
    error: "",
    start: mic.start,
    stop: mic.stop,
  }),
}));
vi.mock("@/services/study-assist.service", async (orig) => ({
  ...(await orig<typeof import("@/services/study-assist.service")>()),
  studyAssistService: {
    report: vi.fn().mockResolvedValue({ reports: [], truncated: false }),
    status: vi.fn().mockResolvedValue({}),
  },
}));
vi.mock("./study-report-dashboard", () => ({ StudyReportDashboard: () => null }));
vi.mock("./room-ai-notes-toggle", () => ({ RoomAiNotesToggle: () => null }));

import { StudyTeacherPanel } from "./study-teacher-panel";

const liveTrack = () => ({ readyState: "live" }) as unknown as MediaStreamTrack;
const scope = { session_id: "s1" };

describe("StudyTeacherPanel auto-listen", () => {
  beforeEach(() => {
    mic.start.mockReset();
    mic.stop.mockReset();
    mic.recording = false;
  });

  it("starts AI transcription as soon as the teacher's mic is on", () => {
    render(<StudyTeacherPanel scope={scope} live micTrack={liveTrack()} micMuted={false} />);
    expect(mic.start).toHaveBeenCalledTimes(1);
  });

  it("waits while the mic is muted, then starts when it is unmuted", () => {
    const track = liveTrack();
    const view = render(<StudyTeacherPanel scope={scope} live micTrack={track} micMuted />);
    expect(mic.start).not.toHaveBeenCalled();
    view.rerender(<StudyTeacherPanel scope={scope} live micTrack={track} micMuted={false} />);
    expect(mic.start).toHaveBeenCalledTimes(1);
  });

  it("does not start without a LiveKit mic track or while server notes are on", () => {
    render(<StudyTeacherPanel scope={scope} live micTrack={null} micMuted={false} />);
    render(<StudyTeacherPanel scope={scope} live micTrack={liveTrack()} micMuted={false} serverNotesOn />);
    expect(mic.start).not.toHaveBeenCalled();
  });

  it("does not restart after the teacher stops it manually", async () => {
    const track = liveTrack();
    mic.recording = true;
    const view = render(<StudyTeacherPanel scope={scope} live micTrack={track} micMuted={false} />);
    // Live panel starts collapsed: open it to reach the stop button.
    fireEvent.click(screen.getByRole("button", { name: /Trợ giảng AI/ }));
    fireEvent.click(screen.getByRole("button", { name: /Dừng AI chép lời/ }));
    expect(mic.stop).toHaveBeenCalledTimes(1);
    mic.recording = false;
    await act(async () => {
      view.rerender(<StudyTeacherPanel scope={scope} live micTrack={track} micMuted={false} />);
    });
    expect(mic.start).not.toHaveBeenCalled();
  });
});
