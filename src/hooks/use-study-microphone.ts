"use client";
import { useEffect, useRef, useState } from "react";
import {
  studyAssistService,
  type StudyScope,
  type StudySegment,
} from "@/services/study-assist.service";
import { MIN_VOICED_MS, createRmsMeter, type RmsMeter } from "@/lib/audio-rms-gate";

export interface StudyMicrophoneOptions {
  /** The open LiveKit microphone track. It is cloned, so no second permission prompt appears. */
  track?: MediaStreamTrack | null;
  /** True while the LiveKit mic is muted (or server-side notes are on): recording pauses and resumes by itself. */
  paused?: boolean;
}

const AUDIO_CONSTRAINTS = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

/** Clone of the live LiveKit track (with the processing constraints re-applied), or a fresh getUserMedia stream. */
async function openStream(track?: MediaStreamTrack | null): Promise<MediaStream> {
  if (track && track.readyState === "live") {
    const clone = track.clone();
    await clone.applyConstraints(AUDIO_CONSTRAINTS).catch(() => {});
    return new MediaStream([clone]);
  }
  return navigator.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS, video: false });
}

/** Standalone 20-second recordings have their own WebM header (MediaRecorder timeslice blobs do not). */
export function useStudyMicrophone(
  scope: StudyScope,
  onSegments: (segments: StudySegment[]) => void,
  startedAt?: string | null,
  options: StudyMicrophoneOptions = {}
) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const stopRef = useRef<() => void>(() => {});
  const pausedRef = useRef(Boolean(options.paused));
  const syncPauseRef = useRef<() => void>(() => {});
  const trackRef = useRef(options.track);
  trackRef.current = options.track;
  useEffect(() => {
    pausedRef.current = Boolean(options.paused);
    syncPauseRef.current();
  }, [options.paused]);
  const callback = useRef(onSegments);
  callback.current = onSegments;
  const starting = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopRef.current();
    };
  }, []);
  const start = async () => {
    if (starting.current || recording) return;
    starting.current = true;
    setError("");
    let stream: MediaStream | null = null;
    try {
      stream = await openStream(trackRef.current);
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      let stopped = false,
        recorder: MediaRecorder | null = null,
        timer: ReturnType<typeof setTimeout> | undefined;
      const meter: RmsMeter | null = createRmsMeter(stream);
      let idle = false;
      stream.getAudioTracks()[0]?.addEventListener("ended", () => {
        if (stopped) return;
        setError("Mic trong lớp đã ngắt. Hãy bật lại mic AI.");
        stopRef.current();
      });
      const controller = new AbortController();
      const epoch = startedAt ? Date.parse(startedAt) : NaN;
      const offset = Number.isFinite(epoch) ? Math.max(0, Date.now() - epoch) : 0;
      const origin = performance.now() - offset;
      let queue: { blob: Blob; start: number }[] = [];
      let processing = false;
      const processQueue = async () => {
        if (processing) return;
        processing = true;
        try {
          while (queue.length && !stopped) {
            const item = queue.shift()!;
            const segments = await studyAssistService.transcribe(
              scope,
              item.blob,
              controller.signal
            );
            if (!stopped)
              callback.current(
                segments.map((s) => ({
                  ...s,
                  start: s.start + item.start,
                  end: s.end + item.start,
                }))
              );
          }
        } catch {
          if (!stopped) {
            setError("Chưa chép lời được. AI sẽ thử lại khi bạn tắt rồi bật mic, hoặc nhập bản chép lời.");
            stopRef.current();
          }
        } finally {
          processing = false;
        }
      };
      stopRef.current = () => {
        stopped = true;
        clearTimeout(timer);
        controller.abort();
        queue = [];
        meter?.stop();
        if (recorder?.state !== "inactive") recorder?.stop();
        stream?.getTracks().forEach((t) => t.stop());
        if (alive.current) setRecording(false);
      };
      const record = () => {
        if (stopped || !stream) return;
        if (pausedRef.current) {
          idle = true;
          return;
        }
        idle = false;
        meter?.takeVoicedMs();
        const startAt = (performance.now() - origin) / 1000;
        recorder = new MediaRecorder(stream);
        const blobs: BlobPart[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size) blobs.push(e.data);
        };
        recorder.onstop = () => {
          if (stopped) return;
          if (queue.length >= 3) {
            setError(
              "Chép lời chưa theo kịp âm thanh. Đã dừng mic AI; bạn có thể nhập bản chép lời."
            );
            stopRef.current();
            return;
          }
          // Silence is dropped here: only clips with enough voiced time are transcribed.
          const voiced = meter ? meter.takeVoicedMs() >= MIN_VOICED_MS : true;
          if (voiced) {
            queue.push({ blob: new Blob(blobs, { type: recorder?.mimeType }), start: startAt });
            void processQueue();
          }
          record();
        };
        recorder.onerror = () => {
          setError("Không ghi được âm thanh. Hãy kiểm tra quyền microphone.");
          stopRef.current();
        };
        recorder.start();
        timer = setTimeout(() => recorder?.stop(), 20000);
      };
      syncPauseRef.current = () => {
        if (stopped) return;
        if (pausedRef.current) {
          if (recorder && recorder.state !== "inactive") {
            clearTimeout(timer);
            recorder.stop();
          }
        } else if (idle) record();
      };
      setRecording(true);
      record();
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setError("Chưa mở được microphone. Bạn có thể nhập lời giảng hoặc tải bản chép lời.");
    } finally {
      starting.current = false;
    }
  };
  return {
    recording,
    /** Recording is armed but waiting because the mic is muted. */
    paused: recording && Boolean(options.paused),
    error,
    start,
    stop: () => stopRef.current(),
  };
}
