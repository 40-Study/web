import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAudioContext } from "@/test-utils/fake-audio-context";
import { MIN_VOICED_MS, RMS_SPEECH_THRESHOLD, createRmsMeter, rmsOf } from "./audio-rms-gate";

describe("rmsOf", () => {
  it("is the root mean square of the samples", () => {
    expect(rmsOf([])).toBe(0);
    expect(rmsOf([0, 0, 0])).toBe(0);
    expect(rmsOf([0.5, -0.5, 0.5, -0.5])).toBeCloseTo(0.5);
    expect(rmsOf([1, 0])).toBeCloseTo(Math.SQRT1_2);
  });
});

describe("createRmsMeter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudioContext.level = 0;
    FakeAudioContext.instances = [];
  });
  afterEach(() => vi.useRealTimers());
  const open = () =>
    createRmsMeter({} as MediaStream, { AudioContextCtor: FakeAudioContext as unknown as typeof AudioContext })!;

  it("counts voiced time only while the level is above the threshold", () => {
    const meter = open();
    FakeAudioContext.level = RMS_SPEECH_THRESHOLD * 4;
    vi.advanceTimersByTime(700);
    FakeAudioContext.level = RMS_SPEECH_THRESHOLD / 4;
    vi.advanceTimersByTime(900);
    expect(meter.takeVoicedMs()).toBe(700);
    expect(meter.takeVoicedMs()).toBe(0);
    meter.stop();
  });

  it("treats silence as below the minimum voiced time", () => {
    const meter = open();
    vi.advanceTimersByTime(20_000);
    expect(meter.takeVoicedMs()).toBeLessThan(MIN_VOICED_MS);
    meter.stop();
  });

  it("stops measuring and closes the context", () => {
    const meter = open();
    meter.stop();
    FakeAudioContext.level = 0.5;
    vi.advanceTimersByTime(1000);
    expect(meter.takeVoicedMs()).toBe(0);
    expect(FakeAudioContext.instances[0].closed).toBe(true);
  });

  it("returns null when no AudioContext exists", () => {
    vi.stubGlobal("AudioContext", undefined);
    expect(createRmsMeter({} as MediaStream)).toBeNull();
    vi.unstubAllGlobals();
  });
});
