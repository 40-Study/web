import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { studyAssistService } from "@/services/study-assist.service";
import { FakeAudioContext } from "@/test-utils/fake-audio-context";
import { useStudyMicrophone } from "./use-study-microphone";

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  state = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeRecorder.instances.push(this);
  }
  start() {
    this.state = "recording";
  }
  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["audio"]) });
    this.onstop?.();
  }
}
class FakeStream {
  constructor(private tracks: unknown[]) {}
  getTracks = () => this.tracks;
  getAudioTracks = () => this.tracks;
}

const scope = { session_id: "s1" };
const segment = [{ start: 0, end: 2, text: "xin chào" }];
const newTrack = () => {
  const clone = { stop: vi.fn(), applyConstraints: vi.fn().mockResolvedValue(undefined), addEventListener: vi.fn() };
  const track = { readyState: "live", stop: vi.fn(), clone: vi.fn(() => clone) };
  return { track: track as unknown as MediaStreamTrack, clone, original: track };
};
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("useStudyMicrophone with the LiveKit microphone track", () => {
  const getUserMedia = vi.fn();
  let transcribe: MockInstance;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeRecorder.instances = [];
    FakeAudioContext.level = 0;
    FakeAudioContext.instances = [];
    getUserMedia.mockReset();
    vi.stubGlobal("MediaRecorder", FakeRecorder);
    vi.stubGlobal("MediaStream", FakeStream);
    vi.stubGlobal("AudioContext", FakeAudioContext);
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
    transcribe = vi.spyOn(studyAssistService, "transcribe").mockResolvedValue(segment);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const startWith = async (props: { track?: MediaStreamTrack | null; paused?: boolean }) => {
    const onSegments = vi.fn();
    const hook = renderHook((p) => useStudyMicrophone(scope, onSegments, null, p), { initialProps: props });
    await act(async () => {
      await hook.result.current.start();
    });
    return { ...hook, onSegments };
  };

  it("clones the open track with processing constraints and never asks for a second permission", async () => {
    const { track, clone, original } = newTrack();
    const { result } = await startWith({ track });
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(clone.applyConstraints).toHaveBeenCalledWith({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    });
    expect(result.current.recording).toBe(true);
    expect(FakeRecorder.instances[0].state).toBe("recording");
    act(() => result.current.stop());
    expect(clone.stop).toHaveBeenCalled();
    expect(original.stop).not.toHaveBeenCalled();
  });

  it("falls back to getUserMedia when no LiveKit track is open", async () => {
    getUserMedia.mockResolvedValue(new FakeStream([{ stop: vi.fn(), addEventListener: vi.fn() }]));
    await startWith({});
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
  });

  it("uploads clips with speech and drops silent ones", async () => {
    const { track } = newTrack();
    const { onSegments } = await startWith({ track });
    FakeAudioContext.level = 0.05;
    await advance(1000);
    FakeAudioContext.level = 0;
    await advance(19_000);
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(onSegments).toHaveBeenCalledTimes(1);
    await advance(20_000);
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(FakeRecorder.instances).toHaveLength(3);
  });

  it("pauses when the mic is muted, keeps what was said, and resumes on unmute", async () => {
    const { track } = newTrack();
    const { result, rerender } = await startWith({ track, paused: false });
    FakeAudioContext.level = 0.05;
    await advance(2000);
    rerender({ track, paused: true });
    await advance(0);
    expect(FakeRecorder.instances[0].state).toBe("inactive");
    expect(FakeRecorder.instances).toHaveLength(1);
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(result.current.paused).toBe(true);
    await advance(60_000);
    expect(FakeRecorder.instances).toHaveLength(1);
    rerender({ track, paused: false });
    expect(FakeRecorder.instances).toHaveLength(2);
    expect(FakeRecorder.instances[1].state).toBe("recording");
    expect(result.current.paused).toBe(false);
  });

  it("starts armed but idle when the mic is already muted", async () => {
    const { track } = newTrack();
    const { result, rerender } = await startWith({ track, paused: true });
    expect(result.current.recording).toBe(true);
    expect(FakeRecorder.instances).toHaveLength(0);
    rerender({ track, paused: false });
    expect(FakeRecorder.instances).toHaveLength(1);
  });
});
