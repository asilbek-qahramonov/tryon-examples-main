"use client";

import { useEffect, useRef, useState } from "react";
import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";

// Keep in sync with the installed @mediapipe/tasks-vision version (package.json).
const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

const DETECT_EVERY_MS = 120;
// The person must stay inside the template this long before we start.
const HOLD_MS = 1200;

// Landmark indices (MediaPipe Pose).
const NOSE = 0;
const L_SHOULDER = 11;
const R_SHOULDER = 12;

// Template geometry, in normalized video coordinates (0..1).
// Matches the silhouette drawn by FramingGuide.
const MIN_SHOULDER_WIDTH = 0.2; // smaller -> person is too far
const MAX_SHOULDER_WIDTH = 0.55; // larger -> person is too close
const CENTER_TOLERANCE = 0.13; // shoulder midpoint distance from x = 0.5
const MIN_NOSE_Y = 0.06; // head not cut off at the top
const MAX_SHOULDER_Y = 0.85; // shoulders not below the frame

export type FramingHint =
  | "loading"
  | "no-person"
  | "too-far"
  | "too-close"
  | "move-center"
  | "head-cut"
  | "show-shoulders"
  | "hold"
  | "ready";

function visible(p: NormalizedLandmark | undefined): p is NormalizedLandmark {
  return Boolean(p) && (p!.visibility ?? 1) > 0.5;
}

function evaluate(landmarks: NormalizedLandmark[] | undefined): FramingHint {
  if (!landmarks) return "no-person";
  const nose = landmarks[NOSE];
  const ls = landmarks[L_SHOULDER];
  const rs = landmarks[R_SHOULDER];

  if (!visible(nose)) return "no-person";
  if (nose.y < MIN_NOSE_Y) return "head-cut";
  if (!visible(ls) || !visible(rs)) return "show-shoulders";
  if (Math.max(ls.y, rs.y) > MAX_SHOULDER_Y) return "show-shoulders";

  const width = Math.abs(ls.x - rs.x);
  if (width < MIN_SHOULDER_WIDTH) return "too-far";
  if (width > MAX_SHOULDER_WIDTH) return "too-close";

  const midX = (ls.x + rs.x) / 2;
  if (Math.abs(midX - 0.5) > CENTER_TOLERANCE) return "move-center";

  return "hold";
}

async function createLandmarker(): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(WASM_URL);
  const options = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "VIDEO" as const,
    numPoses: 1,
  });
  try {
    return await PoseLandmarker.createFromOptions(vision, options("GPU"));
  } catch {
    // Some browsers/GPUs can't run the GPU delegate.
    return await PoseLandmarker.createFromOptions(vision, options("CPU"));
  }
}

/**
 * Watches the camera preview and reports whether the person stands inside
 * the on-screen template. `aligned` turns true once they have held the
 * position for HOLD_MS. If the pose model can't load, `failed` is true and
 * the caller should let the user start manually.
 */
export function usePoseFraming(
  video: HTMLVideoElement | null,
  enabled: boolean
) {
  const [hint, setHint] = useState<FramingHint>("loading");
  const [progress, setProgress] = useState(0); // 0..1 of HOLD_MS
  const [aligned, setAligned] = useState(false);
  const [failed, setFailed] = useState(false);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const [modelReady, setModelReady] = useState(false);

  // Load the model once per modal.
  useEffect(() => {
    let cancelled = false;
    createLandmarker()
      .then((lm) => {
        if (cancelled) {
          lm.close();
          return;
        }
        landmarkerRef.current = lm;
        setModelReady(true);
      })
      .catch((err) => {
        console.error("Pose model failed to load:", err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  // Detection loop, only while enabled.
  useEffect(() => {
    if (!enabled || !modelReady || !video) return;

    let raf = 0;
    let lastRun = 0;
    let lastTs = 0;
    let holdStart: number | null = null;
    let stopped = false;

    setAligned(false);
    setProgress(0);

    const tick = (now: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      if (now - lastRun < DETECT_EVERY_MS) return;
      lastRun = now;

      const lm = landmarkerRef.current;
      if (!lm || video.readyState < 2 || video.videoWidth === 0) return;

      // detectForVideo needs strictly increasing timestamps.
      const ts = Math.max(now, lastTs + 1);
      lastTs = ts;

      let result: FramingHint;
      try {
        result = evaluate(lm.detectForVideo(video, ts).landmarks[0]);
      } catch (err) {
        console.error("Pose detection failed:", err);
        stopped = true;
        cancelAnimationFrame(raf);
        setFailed(true);
        return;
      }

      if (result === "hold") {
        holdStart ??= now;
        const p = Math.min(1, (now - holdStart) / HOLD_MS);
        setProgress(p);
        if (p >= 1) {
          setHint("ready");
          setAligned(true);
          stopped = true;
          cancelAnimationFrame(raf);
          return;
        }
        setHint("hold");
      } else {
        holdStart = null;
        setProgress(0);
        setHint(result);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }, [enabled, modelReady, video]);

  return { hint, progress, aligned, failed, modelReady };
}
