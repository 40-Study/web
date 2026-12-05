import type { FaceSample } from "@/lib/attention-face-metrics";

/**
 * MediaPipe assets are fetched at runtime (GET only, no user data) from pinned URLs: the wasm runtime
 * matches the pinned `@mediapipe/tasks-vision` version; the model is the versioned float16 release.
 * Both are too large (wasm ~14 MB, model ~3.7 MB) to vendor under public/.
 */
export const MEDIAPIPE_VERSION = "1.2.3";
export const MEDIAPIPE_WASM_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
export const FACE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export type TrackerRequest =
  | { type: "init"; wasmBase: string; modelUrl: string }
  /** `bitmap` is transferred; the camera frame never leaves the browser. */
  | { type: "frame"; bitmap: ImageBitmap; t: number }
  | { type: "close" };

export type TrackerResponse =
  | { type: "ready" }
  | { type: "sample"; sample: FaceSample; processingMs: number }
  | { type: "error"; message: string };
