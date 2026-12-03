import { vi } from "vitest";

/** Fakes the Web Audio API at the boundary: the analyser returns a constant level. */
export class FakeAudioContext {
  static level = 0;
  static instances: FakeAudioContext[] = [];
  closed = false;
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  resume = () => Promise.resolve();
  close = () => {
    this.closed = true;
    return Promise.resolve();
  };
  createMediaStreamSource = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  createAnalyser = () => ({
    fftSize: 0,
    getFloatTimeDomainData: (buffer: Float32Array) => buffer.fill(FakeAudioContext.level),
  });
}
