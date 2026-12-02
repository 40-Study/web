"use client";
import { useEffect, useRef, useState } from "react";
import {
  studyAssistService,
  type StudyScope,
  type StudySegment,
} from "@/services/study-assist.service";

/** Standalone 20-second recordings have their own WebM header (MediaRecorder timeslice blobs do not). */
export function useStudyMicrophone(
  scope: StudyScope,
  onSegments: (segments: StudySegment[]) => void,
  startedAt?: string | null
) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const stopRef = useRef<() => void>(() => {});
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
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      let stopped = false,
        recorder: MediaRecorder | null = null,
        timer: ReturnType<typeof setTimeout> | undefined;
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
            setError("Chưa chép lời được. Kiểm tra dịch vụ Gipformer hoặc nhập bản chép lời.");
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
        if (recorder?.state !== "inactive") recorder?.stop();
        stream?.getTracks().forEach((t) => t.stop());
        if (alive.current) setRecording(false);
      };
      const record = () => {
        if (stopped || !stream) return;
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
          queue.push({ blob: new Blob(blobs, { type: recorder?.mimeType }), start: startAt });
          void processQueue();
          record();
        };
        recorder.onerror = () => {
          setError("Không ghi được âm thanh. Hãy kiểm tra quyền microphone.");
          stopRef.current();
        };
        recorder.start();
        timer = setTimeout(() => recorder?.stop(), 20000);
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
  return { recording, error, start, stop: () => stopRef.current() };
}
