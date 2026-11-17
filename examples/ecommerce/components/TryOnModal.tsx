"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { Product } from "@/lib/products";
import { useCamera } from "@/hooks/useCamera";
import { useDecartRealtime } from "@/hooks/useDecartRealtime";
import { FramingHint, usePoseFraming } from "@/hooks/usePoseFraming";
import { urlToImageBlob, resizeImageBlob } from "@/lib/image-utils";

interface TryOnModalProps {
  product: Product;
  onClose: () => void;
}

// "align": camera preview + template, waiting for the person to fit it.
// "live":  connected to Decart (or connecting), garment being applied.
type Phase = "align" | "live";

const HINTS: Record<FramingHint, string> = {
  loading: "Tayyorlanmoqda…",
  "no-person": "Kameraga qarab, qolip ichiga turing",
  "too-far": "Biroz yaqinroq keling",
  "too-close": "Biroz orqaroq turing",
  "move-center": "Qolipning o'rtasiga o'ting",
  "head-cut": "Boshingiz to'liq ko'rinsin",
  "show-shoulders": "Yelkalaringiz ko'rinsin",
  hold: "Ajoyib! Qimirlamay turing…",
  ready: "Boshlanmoqda…",
};

function friendlyError(message: string): string {
  if (/credit/i.test(message)) {
    return "Decart hisobida kredit tugagan. Hisobni to'ldiring va qayta urinib ko'ring.";
  }
  return message;
}

export function TryOnModal({ product, onClose }: TryOnModalProps) {
  const { stream, error: camError, startCamera, stopCamera } = useCamera();
  const { status, error: rtError, connect, disconnect, clientRef } =
    useDecartRealtime();

  const [phase, setPhase] = useState<Phase>("align");
  const [attempt, setAttempt] = useState(0);
  const [remoteReady, setRemoteReady] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [localVideo, setLocalVideo] = useState<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const [prompt, setPrompt] = useState(product.prompt);
  const [showPrompt, setShowPrompt] = useState(false);
  const garmentBlobRef = useRef<Blob | null>(null);
  const garmentPromiseRef = useRef<Promise<Blob> | null>(null);

  const framing = usePoseFraming(localVideo, phase === "align" && !!stream);

  // 1) Open the camera and preload the garment as soon as the modal opens.
  useEffect(() => {
    startCamera();
    const garment = urlToImageBlob(product.image).then((b) => resizeImageBlob(b));
    garment.catch(() => undefined); // surfaced later when awaited
    garmentPromiseRef.current = garment;
    return () => {
      stopCamera();
    };
  }, [product, startCamera, stopCamera]);

  // Show the person's own camera while they line up / while connecting.
  useEffect(() => {
    if (localVideo && stream && localVideo.srcObject !== stream) {
      localVideo.srcObject = stream;
    }
  }, [localVideo, stream]);

  // 2) Once the person fits the template, go live.
  useEffect(() => {
    if (phase === "align" && framing.aligned) setPhase("live");
  }, [phase, framing.aligned]);

  const handleRemoteStream = useCallback((remoteStream: MediaStream) => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, []);

  // 3) Connect to Decart only in the live phase (saves credits while aligning).
  useEffect(() => {
    if (phase !== "live" || !stream) return;
    let cancelled = false;
    setRemoteReady(false);
    setStartError(null);

    async function start(mediaStream: MediaStream) {
      try {
        const res = await fetch("/api/tokens", { method: "POST" });
        if (!res.ok) throw new Error(`Token olinmadi (${res.status})`);
        const { apiKey } = await res.json();
        if (cancelled) return;

        const rtClient = await connect({
          apiKey,
          stream: mediaStream,
          onRemoteStream: handleRemoteStream,
        });
        if (!rtClient || cancelled) return;

        const garment = await garmentPromiseRef.current!;
        if (cancelled) return;
        garmentBlobRef.current = garment;
        rtClient.setImage(garment, { prompt: product.prompt, enhance: false });
      } catch (err) {
        if (!cancelled) {
          setStartError(err instanceof Error ? err.message : "Ulanib bo'lmadi");
        }
      }
    }

    start(stream);
    return () => {
      cancelled = true;
      disconnect();
    };
  }, [phase, attempt, stream, product, connect, disconnect, handleRemoteStream]);

  // Stop the SDK's automatic retries on a hard error (e.g. no credits),
  // otherwise it keeps reconnecting in a loop.
  useEffect(() => {
    if (phase === "live" && status === "error") disconnect();
  }, [phase, status, disconnect]);

  const handleClose = () => {
    disconnect();
    stopCamera();
    onClose();
  };

  const handleRetry = () => {
    disconnect();
    setRemoteReady(false);
    setAttempt((a) => a + 1);
  };

  const handlePromptSubmit = () => {
    if (!clientRef.current || !garmentBlobRef.current) return;
    clientRef.current.setImage(garmentBlobRef.current, {
      prompt,
      enhance: false,
    });
  };

  const liveError =
    phase === "live" ? startError || rtError : null;
  const failed =
    phase === "live" &&
    (Boolean(liveError) || (status === "disconnected" && !remoteReady));
  const error = camError || liveError;

  let statusLabel: string;
  if (camError) statusLabel = "Kamera ochilmadi";
  else if (!stream) statusLabel = "Kamera ochilmoqda…";
  else if (phase === "align") {
    statusLabel = framing.failed
      ? "Qolipga turing va \"Boshlash\"ni bosing"
      : HINTS[framing.hint];
  } else if (failed) statusLabel = "Ulanishda xatolik";
  else if (remoteReady && status === "generating") statusLabel = "Jonli";
  else if (status === "reconnecting") statusLabel = "Qayta ulanmoqda…";
  else statusLabel = "Kiyim kiydirilmoqda…";

  const inTemplate =
    phase === "live" || framing.hint === "hold" || framing.hint === "ready";
  const showRemote = phase === "live" && remoteReady;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 sm:p-8">
      <div className="relative w-full max-w-5xl max-h-full bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-gray-100">
          <div className="min-w-0">
            <h2 className="font-semibold text-lg truncate">Try On: {product.name}</h2>
            <p className="text-sm text-gray-500">{statusLabel}</p>
          </div>
          <button
            onClick={handleClose}
            aria-label="Yopish"
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors text-gray-500 shrink-0"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="relative flex-1 min-h-0 aspect-[4/3] bg-gray-900 overflow-hidden">
          {/* The person's own camera: visible while aligning and connecting. */}
          <video
            ref={setLocalVideo}
            autoPlay
            playsInline
            muted
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
              showRemote ? "opacity-0" : "opacity-100"
            }`}
            style={{ transform: "scaleX(-1)" }}
          />
          {/* Decart output: fades in once frames actually arrive. */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            muted
            onPlaying={() => setRemoteReady(true)}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
              showRemote ? "opacity-100" : "opacity-0"
            }`}
            style={{ transform: "scaleX(-1)" }}
          />

          {!showRemote && stream && (
            <FramingGuide active={inTemplate} progress={phase === "live" ? 1 : framing.progress} />
          )}

          {!showRemote && stream && (
            <div className="absolute inset-x-0 bottom-0 p-4 flex flex-col items-center gap-3 bg-gradient-to-t from-black/70 to-transparent">
              {phase === "live" && !failed && (
                <div className="flex items-center gap-2 text-white text-sm">
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  Kiyim kiydirilmoqda, bir necha soniya…
                </div>
              )}
              {phase === "align" && (
                <>
                  <p className="text-white text-base font-medium text-center drop-shadow">
                    {framing.failed
                      ? "Yelkalaringiz qolipga tushadigan qilib turing"
                      : HINTS[framing.hint]}
                  </p>
                  <button
                    onClick={() => setPhase("live")}
                    className={
                      framing.failed
                        ? "px-5 py-2.5 bg-white text-gray-900 rounded-lg text-sm font-medium"
                        : "text-xs text-white/70 hover:text-white underline underline-offset-2"
                    }
                  >
                    {framing.failed ? "Boshlash" : "Hozir boshlash"}
                  </button>
                </>
              )}
              {failed && (
                <button
                  onClick={handleRetry}
                  className="px-5 py-2.5 bg-white text-gray-900 rounded-lg text-sm font-medium"
                >
                  Qayta urinish
                </button>
              )}
            </div>
          )}

          {showRemote && status === "generating" && (
            <div className="absolute top-3 right-3 flex items-center gap-2 bg-green-500/90 text-white text-xs font-medium px-3 py-1.5 rounded-full">
              <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
              Live
            </div>
          )}
        </div>

        <div className="p-4 border-t border-gray-100">
          <button
            onClick={() => setShowPrompt(!showPrompt)}
            className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
          >
            {showPrompt ? "Hide prompt" : "Show prompt"}
          </button>
          {showPrompt && (
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handlePromptSubmit()}
                className="flex-1 min-w-0 text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-black/10"
              />
              <button
                onClick={handlePromptSubmit}
                className="text-sm px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors"
              >
                Apply
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="p-4 bg-red-50 text-red-700 text-sm">{friendlyError(error)}</div>
        )}
      </div>
    </div>
  );
}

/**
 * Head-and-shoulders silhouette the person lines up with. Its proportions
 * match the checks in usePoseFraming (centered, shoulders ~20–55% of width).
 */
function FramingGuide({ active, progress }: { active: boolean; progress: number }) {
  const color = active ? "#22c55e" : "rgba(255,255,255,0.85)";
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none"
      viewBox="0 0 400 300"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <mask id="guide-cutout">
          <rect width="400" height="300" fill="white" />
          <ellipse cx="200" cy="95" rx="42" ry="54" fill="black" />
          <path d="M70 300 C70 215 120 175 200 172 C280 175 330 215 330 300 Z" fill="black" />
        </mask>
      </defs>
      {/* Dim everything outside the template. */}
      <rect width="400" height="300" fill="rgba(0,0,0,0.35)" mask="url(#guide-cutout)" />
      <ellipse
        cx="200" cy="95" rx="42" ry="54"
        fill="none" stroke={color} strokeWidth="2.5"
        strokeDasharray={active ? undefined : "8 6"}
      />
      <path
        d="M70 300 C70 215 120 175 200 172 C280 175 330 215 330 300"
        fill="none" stroke={color} strokeWidth="2.5"
        strokeDasharray={active ? undefined : "8 6"}
      />
      {progress > 0 && progress < 1 && (
        <rect x="150" y="14" width={100 * progress} height="4" rx="2" fill="#22c55e" />
      )}
    </svg>
  );
}
