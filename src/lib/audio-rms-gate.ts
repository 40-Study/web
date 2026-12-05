/**
 * RMS silence gating for the client-side note-taking microphone. The meter only measures; the caller
 * drops recordings that never contained enough voiced time, so silence is not sent for transcription.
 */

/** About -38 dBFS; the stream already has noise suppression and auto gain applied. */
export const RMS_SPEECH_THRESHOLD = 0.012;
/** Same minimum speech length as the server note-taker's VAD. */
export const MIN_VOICED_MS = 600;
const METER_INTERVAL_MS = 100;

export function rmsOf(samples: ArrayLike<number>): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

export interface RmsMeter {
  /** Voiced milliseconds since the previous call (the counter is reset). */
  takeVoicedMs(): number;
  stop(): void;
}

export interface RmsMeterOptions {
  /** Injected at the boundary so tests can fake the Web Audio API. */
  AudioContextCtor?: typeof AudioContext;
  threshold?: number;
  intervalMs?: number;
}

/** AudioContext + AnalyserNode meter that is not connected to any output (no playback, no echo). */
export function createRmsMeter(stream: MediaStream, options: RmsMeterOptions = {}): RmsMeter | null {
  const Ctor =
    options.AudioContextCtor ??
    (typeof window !== "undefined"
      ? (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined);
  if (!Ctor) return null;
  const threshold = options.threshold ?? RMS_SPEECH_THRESHOLD;
  const interval = options.intervalMs ?? METER_INTERVAL_MS;
  const context = new Ctor();
  void context.resume?.().catch(() => {});
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  let voiced = 0;
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buffer);
    if (rmsOf(buffer) >= threshold) voiced += interval;
  }, interval);
  return {
    takeVoicedMs() {
      const value = voiced;
      voiced = 0;
      return value;
    },
    stop() {
      clearInterval(timer);
      source.disconnect();
      void context.close?.().catch(() => {});
    },
  };
}
