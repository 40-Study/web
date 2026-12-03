/**
 * Attention tracker Web Worker. Receives camera frames (ImageBitmap) from the page, runs MediaPipe
 * FaceLandmarker locally and posts back numeric head-pose/gaze/eye signals only.
 * Nothing here talks to the network about frames: the only requests are the GET downloads of the
 * wasm runtime and model performed by MediaPipe itself.
 */
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import {
  PerclosWindow,
  absentSample,
  eulerFromMatrix,
  gazeFromBlendshapes,
  type FaceSample,
} from "@/lib/attention-face-metrics";
import type { TrackerRequest, TrackerResponse } from "./attention-tracker-protocol";

interface WorkerScope {
  postMessage(message: TrackerResponse): void;
  onmessage: ((event: MessageEvent<TrackerRequest>) => void) | null;
  close(): void;
}
const scope = self as unknown as WorkerScope;
const reply = (message: TrackerResponse) => scope.postMessage(message);

let landmarker: FaceLandmarker | null = null;
let lastTimestamp = 0;
const perclos = new PerclosWindow();

async function create(wasmBase: string, modelUrl: string): Promise<FaceLandmarker> {
  // Next.js/webpack emits this as a classic worker, so the classic (importScripts) wasm loader is used.
  const fileset = await FilesetResolver.forVisionTasks(wasmBase);
  const options = {
    runningMode: "VIDEO" as const,
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
  };
  try {
    return await FaceLandmarker.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: modelUrl, delegate: "GPU" },
    });
  } catch {
    return FaceLandmarker.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: modelUrl, delegate: "CPU" },
    });
  }
}

function analyse(bitmap: ImageBitmap, t: number): FaceSample {
  // MediaPipe requires strictly increasing timestamps in VIDEO mode.
  lastTimestamp = Math.max(lastTimestamp + 1, Math.round(t));
  const result = landmarker!.detectForVideo(bitmap, lastTimestamp);
  const matrix = result.facialTransformationMatrixes?.[0]?.data;
  const pose = matrix ? eulerFromMatrix(matrix) : null;
  const shapes = result.faceBlendshapes?.[0]?.categories;
  if (!result.faceLandmarks?.length || !pose || !shapes) {
    perclos.reset();
    return absentSample(t);
  }
  const gaze = gazeFromBlendshapes(shapes);
  return { t, present: true, ...pose, ...gaze, perclos: perclos.push(t, gaze.eyeClose) };
}

scope.onmessage = async (event) => {
  const msg = event.data;
  try {
    if (msg.type === "init") {
      landmarker = await create(msg.wasmBase, msg.modelUrl);
      reply({ type: "ready" });
    } else if (msg.type === "frame") {
      if (!landmarker) return;
      const started = performance.now();
      const sample = analyse(msg.bitmap, msg.t);
      reply({ type: "sample", sample, processingMs: performance.now() - started });
    } else if (msg.type === "close") {
      landmarker?.close();
      landmarker = null;
      scope.close();
    }
  } catch (error) {
    reply({ type: "error", message: error instanceof Error ? error.message : "tracker failed" });
  } finally {
    if (msg.type === "frame") msg.bitmap.close();
  }
};
