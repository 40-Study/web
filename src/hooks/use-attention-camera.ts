"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createAttentionPipeline, type GazeSnapshot } from "@/lib/attention-pipeline";
import { subscribeInteractions } from "@/lib/interaction-tracker";
import {
  FACE_LANDMARKER_MODEL_URL,
  MEDIAPIPE_WASM_BASE,
  type TrackerRequest,
  type TrackerResponse,
} from "@/workers/attention-tracker-protocol";

export type AttentionCameraStatus = "off" | "starting" | "calibrating" | "running" | "error";

const VISIBLE_INTERVAL_MS = 400; // 2.5 FPS
const SLOW_INTERVAL_MS = 1000; // 1 FPS when the tab is hidden or the device cannot keep up
const SLOW_PROCESSING_MS = 350;
/** Wasm runtime + model are ~18 MB from a CDN: without a limit a blocked/slow download looks like endless calibration. */
export const MODEL_LOAD_TIMEOUT_MS = 45_000;

/** Vietnamese reason for a failed getUserMedia, so the student knows whether to change a browser setting or close another app. */
export function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Trình duyệt đang chặn camera. Hãy cho phép camera cho trang này rồi bấm Bật camera.";
  if (name === "NotReadableError" || name === "AbortError")
    return "Camera đang được ứng dụng khác dùng. Hãy đóng ứng dụng đó rồi bấm Bật camera.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Không tìm thấy camera trên thiết bị này.";
  return "Không mở được camera. Bạn vẫn học bình thường khi tắt camera.";
}

/** Delay before the next camera frame is analysed. */
export function nextFrameDelay(hidden: boolean, avgProcessingMs: number): number {
  return hidden || avgProcessingMs > SLOW_PROCESSING_MS ? SLOW_INTERVAL_MS : VISIBLE_INTERVAL_MS;
}

const NO_GAZE: GazeSnapshot = { gaze: null, quality: "none" };

/**
 * Opt-in camera attention tracking. Frames go camera -> hidden <video> -> ImageBitmap -> Web Worker;
 * only numeric landmarks-derived signals come back. `gazeRef` always holds the latest classification.
 */
export function useAttentionCamera(enabled: boolean) {
  const [status, setStatus] = useState<AttentionCameraStatus>("off");
  const [error, setError] = useState("");
  const gazeRef = useRef<GazeSnapshot>(NO_GAZE);
  const quizActive = useRef(false);
  const lastInteractionAt = useRef<number | null>(null);

  useEffect(() => subscribeInteractions(() => (lastInteractionAt.current = performance.now())), []);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let stream: MediaStream | null = null;
    let worker: Worker | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let loadTimer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    let avgProcessing = 0;
    let warm = false;
    const pipeline = createAttentionPipeline();
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    setStatus("starting");
    setError("");

    const fail = (message: string) => {
      if (disposed) return;
      gazeRef.current = NO_GAZE;
      setError(message);
      setStatus("error");
    };
    const send = (message: TrackerRequest, transfer: Transferable[] = []) =>
      worker?.postMessage(message, transfer);

    const tick = async () => {
      if (disposed) return;
      const hidden = document.visibilityState === "hidden";
      if (!pending && video.readyState >= 2) {
        try {
          const bitmap = await createImageBitmap(video);
          pending = true;
          send({ type: "frame", bitmap, t: performance.now() }, [bitmap]);
        } catch {
          /* a dropped frame is fine */
        }
      }
      timer = setTimeout(tick, nextFrameDelay(hidden, avgProcessing));
    };

    const onMessage = (event: MessageEvent<TrackerResponse>) => {
      const msg = event.data;
      if (disposed) return;
      if (msg.type === "ready") {
        clearTimeout(loadTimer);
        setStatus("calibrating");
        void tick();
      } else if (msg.type === "sample") {
        pending = false;
        // The first inference includes model/GPU warm-up and says nothing about device speed.
        if (warm) avgProcessing = avgProcessing ? avgProcessing * 0.8 + msg.processingMs * 0.2 : msg.processingMs;
        warm = true;
        const snapshot = pipeline.push(msg.sample, {
          quizActive: quizActive.current,
          tabForeground: document.visibilityState === "visible" && document.hasFocus(),
          lastInteractionAt: lastInteractionAt.current,
          now: performance.now(),
        });
        gazeRef.current = snapshot;
        setStatus(snapshot.gaze ? "running" : "calibrating");
      } else if (msg.type === "error") {
        pending = false;
        if (gazeRef.current === NO_GAZE) {
          clearTimeout(loadTimer);
          fail("Chưa khởi động được theo dõi sự chú ý.");
        }
      }
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: "user" },
          audio: false,
        });
        if (disposed) return stream.getTracks().forEach((t) => t.stop());
        stream.getVideoTracks()[0]?.addEventListener("ended", () => fail("Camera đã bị ngắt."));
        video.srcObject = stream;
        await video.play();
        // Unmounted or switched off while play() was pending: the cleanup already ran, so do not start a worker nobody terminates.
        if (disposed) return;
        worker = new Worker(new URL("../workers/attention-tracker.worker.ts", import.meta.url));
        worker.onmessage = onMessage;
        worker.onerror = () => {
          clearTimeout(loadTimer);
          fail("Chưa khởi động được theo dõi sự chú ý.");
        };
        loadTimer = setTimeout(
          () => fail("Không tải được mô hình theo dõi. Kiểm tra mạng rồi bấm Bật camera."),
          MODEL_LOAD_TIMEOUT_MS
        );
        send({ type: "init", wasmBase: MEDIAPIPE_WASM_BASE, modelUrl: FACE_LANDMARKER_MODEL_URL });
      } catch (cause) {
        fail(cameraErrorMessage(cause));
      }
    })();

    return () => {
      disposed = true;
      clearTimeout(timer);
      clearTimeout(loadTimer);
      send({ type: "close" });
      worker?.terminate();
      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      gazeRef.current = NO_GAZE;
      setStatus("off");
    };
  }, [enabled]);

  const setQuizActive = useCallback((active: boolean) => {
    quizActive.current = active;
  }, []);
  /** Called by the quiz modal on each click/choice so online recalibration knows the student is reading it. */
  const noteInteraction = useCallback(() => {
    lastInteractionAt.current = performance.now();
  }, []);

  return { status, error, gazeRef, setQuizActive, noteInteraction };
}
