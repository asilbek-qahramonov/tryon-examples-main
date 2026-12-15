"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { GarmentZone, Product, garmentZone } from "@/lib/products";
import { useCamera } from "@/hooks/useCamera";
import { PROVIDER, useDecartRealtime } from "@/hooks/useDecartRealtime";
import { FramingHint, usePoseFraming } from "@/hooks/usePoseFraming";
import { urlToImageBlob, resizeImageBlob } from "@/lib/image-utils";
import { enterFullscreen, exitFullscreen } from "@/lib/fullscreen";

// Phones and small tablets get a full-screen camera with the product info
// floating on top; wider screens keep the stage + side panel layout.
const COMPACT_QUERY = "(max-width: 1023px)";

// Seconds of live try-on per session (Decart bills 2 credits a second).
const LIVE_LIMIT_S = 30;

function useCompact(): boolean {
  // The modal only renders after a tap, never on the server, so window is safe here.
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(COMPACT_QUERY);
    const update = () => setCompact(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return compact;
}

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
  "show-feet": "Oyog'ingiz ham ko'rinsin — orqaroq turing",
  hold: "Ajoyib! Qimirlamay turing…",
  ready: "Boshlanmoqda…",
};

function friendlyError(message: string): string {
  if (/credit/i.test(message)) {
    return "SnapFit hisobida kredit tugagan. Hisobni to'ldiring va qayta urinib ko'ring.";
  }
  if (isCameraBusy(message)) {
    return "Kamera boshqa dasturda band.";
  }
  return message;
}

// getUserMedia rejects with NotReadableError ("Device in use") when another
// app or tab holds the camera — permission is fine in that case.
function isCameraBusy(message: string): boolean {
  return /in use|could not start|NotReadable/i.test(message);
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

  const compact = useCompact();
  const zone = garmentZone(product);
  const framing = usePoseFraming(localVideo, phase === "align" && !!stream, zone);

  // The stage takes the camera's own shape (landscape webcam or portrait
  // phone), so nothing is cropped and the whole person stays visible.
  const [videoAspect, setVideoAspect] = useState(4 / 3);
  useEffect(() => {
    if (!localVideo) return;
    const update = () => {
      if (localVideo.videoWidth && localVideo.videoHeight) {
        setVideoAspect(localVideo.videoWidth / localVideo.videoHeight);
      }
    };
    update();
    localVideo.addEventListener("loadedmetadata", update);
    localVideo.addEventListener("resize", update);
    return () => {
      localVideo.removeEventListener("loadedmetadata", update);
      localVideo.removeEventListener("resize", update);
    };
  }, [localVideo]);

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
        let apiKey = "";
        let initialImage: Blob | null = null;
        if (PROVIDER === "ikawn") {
          // iKawn opens its session itself (via /api/ikawn/session) and wants the garment up front.
          initialImage = await garmentPromiseRef.current!;
        } else {
          const res = await fetch("/api/tokens", { method: "POST" });
          if (!res.ok) throw new Error(`Token olinmadi (${res.status})`);
          ({ apiKey } = await res.json());
        }
        if (cancelled) return;

        const rtClient = await connect({
          apiKey,
          stream: mediaStream,
          initialImage,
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

  // Hide the browser bars on every screen (phones, desktops, mirror displays).
  // The tap that opened the modal still counts as the user gesture the
  // Fullscreen API asks for.
  useEffect(() => {
    void enterFullscreen();
    return () => {
      void exitFullscreen();
    };
  }, []);

  const handleClose = () => {
    disconnect();
    stopCamera();
    void exitFullscreen();
    onClose();
  };

  const handleRetry = () => {
    disconnect();
    setRemoteReady(false);
    setAttempt((a) => a + 1);
  };

  // Live try-on bills per second, so each session stops after LIVE_LIMIT_S.
  // The clock starts once Decart is connected, not while the camera aligns.
  const [timeUp, setTimeUp] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const sessionStartRef = useRef<number | null>(null);
  const sessionRunning = phase === "live" && !timeUp && (status === "connected" || status === "generating");

  useEffect(() => {
    if (!sessionRunning) return;
    sessionStartRef.current ??= Date.now();
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [sessionRunning]);

  const secondsLeft =
    sessionStartRef.current === null
      ? LIVE_LIMIT_S
      : Math.max(0, LIVE_LIMIT_S - Math.floor((now - sessionStartRef.current) / 1000));

  useEffect(() => {
    if (sessionRunning && secondsLeft === 0) {
      setTimeUp(true);
      disconnect(); // stop spending credits right away
    }
  }, [sessionRunning, secondsLeft, disconnect]);

  const handleExtend = () => {
    sessionStartRef.current = null;
    setTimeUp(false);
    handleRetry();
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
  } else if (timeUp) statusLabel = "Vaqt tugadi";
  else if (failed) statusLabel = "Ulanishda xatolik";
  else if (remoteReady && (status === "generating" || status === "connected")) statusLabel = "Jonli";
  else if (status === "reconnecting") statusLabel = "Qayta ulanmoqda…";
  else statusLabel = "Kiyim kiydirilmoqda…";

  const inTemplate =
    phase === "live" || framing.hint === "hold" || framing.hint === "ready";
  const showRemote = phase === "live" && remoteReady;

  // Close on Escape and keep the page behind from scrolling.
  const closeRef = useRef(handleClose);
  closeRef.current = handleClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Decart reports "generating", iKawn "connected" once frames arrive.
  const liveNow = showRemote && (status === "generating" || status === "connected");
  // Always show the whole camera frame. Cropping it to fill a tall phone
  // screen zooms in and cuts the person off; black bars are the lesser evil.
  const videoFit = "object-contain";
  const currentStep = !stream ? 1 : phase === "align" ? 2 : 3;
  const stepClass = (n: number) => {
    if (n < currentStep || (n === 3 && liveNow)) return "step done";
    if (n === currentStep) return "step on";
    return "step";
  };

  return (
    <div
      className="tm-back fixed inset-0 z-50 bg-black"
      role="dialog"
      aria-modal="true"
      aria-label={`Kiyib ko'rish: ${product.name}`}
    >
      <div
        className={
          compact
            ? "relative w-full h-[100dvh] overflow-hidden bg-black text-[color:var(--fg)]"
            : "tm-panel relative w-full h-[100dvh] overflow-hidden bg-[color:var(--graphite)] text-[color:var(--fg)] grid grid-cols-[minmax(0,1fr)_360px]"
        }
      >
        {/* ---------- stage ---------- */}
        <div className={compact ? "absolute inset-0 bg-black" : "relative h-full bg-black overflow-hidden flex items-center justify-center"}>
          <div
            className={compact ? "relative w-full h-full overflow-hidden" : "relative overflow-hidden"}
            style={
              compact
                ? undefined
                : {
                    // As large as the screen allows while keeping the camera's own shape.
                    aspectRatio: videoAspect,
                    width: `min(100%, calc(100dvh * ${videoAspect}))`,
                  }
            }
          >
            {/* The person's own camera: visible while aligning and connecting. */}
            <video
              ref={setLocalVideo}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 w-full h-full ${videoFit} transition-opacity duration-500 ${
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
              className={`absolute inset-0 w-full h-full ${videoFit} transition-opacity duration-500 ${
                showRemote ? "opacity-100" : "opacity-0"
              }`}
              style={{ transform: "scaleX(-1)" }}
            />

            {!stream && !camError && (
              <div className="absolute inset-0 grid place-items-center">
                <div className="flex items-center gap-3 text-[14px] text-[color:var(--fg2)]">
                  <span className="spin" />
                  Kamera ochilmoqda…
                </div>
              </div>
            )}

            {camError && (
              <div className="absolute inset-0 grid place-items-center p-8 text-center">
                <div className="max-w-[340px]">
                  <p className="display text-[28px] leading-tight">Kamera ochilmadi</p>
                  <p className="mt-2 text-[14px] leading-[1.6] text-[color:var(--fg2)]">
                    {isCameraBusy(camError)
                      ? "Kamerani boshqa dastur yoki brauzer oynasi ishlatyapti. Uni yopib, bu oynani qayta oching."
                      : "Manzil satridagi kamera belgisini bosib ruxsat bering, so'ng oynani yopib, qayta oching."}
                  </p>
                </div>
              </div>
            )}

            {!showRemote && stream && (
              <FramingGuide
                active={inTemplate}
                progress={phase === "live" ? 1 : framing.progress}
                zone={zone}
                aspect={videoAspect}
              />
            )}

            {!showRemote && stream && (
              <div
                className="absolute inset-x-0 bottom-0 px-5 pb-5 pt-16 flex flex-col items-center gap-3 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
                style={compact ? { paddingBottom: "calc(env(safe-area-inset-bottom) + 28px)" } : undefined}
              >
                {phase === "live" && !failed && (
                  <div className="flex items-center gap-3 rounded-full bg-black/45 px-4 py-2 text-white text-[14px]">
                    <span className="spin" />
                    Kiyim kiydirilmoqda, bir necha soniya…
                  </div>
                )}
                {phase === "align" && (
                  <>
                    <p className="display text-white text-[clamp(20px,2.4vw,28px)] leading-tight text-center drop-shadow">
                      {framing.failed
                        ? zone === "full"
                          ? "Boshdan oyoqqacha qolipga tushadigan qilib turing"
                          : "Yelkalaringiz qolipga tushadigan qilib turing"
                        : HINTS[framing.hint]}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPhase("live")}
                      className={
                        framing.failed
                          ? "btn sm"
                          : "text-[13px] text-white/75 hover:text-white underline underline-offset-4 decoration-white/40"
                      }
                    >
                      {framing.failed ? "Boshlash" : "Hozir boshlash"}
                    </button>
                  </>
                )}
                {failed && (
                  <button type="button" onClick={handleRetry} className="btn sm">
                    Qayta urinish
                  </button>
                )}
              </div>
            )}

            {liveNow && !timeUp && (
              <div
                className={`absolute top-4 left-4 flex items-center gap-2 rounded-full text-white text-[12px] font-medium tracking-[0.12em] uppercase px-3.5 py-2 transition-colors ${
                  secondsLeft <= 10 ? "bg-[rgba(196,64,48,0.85)]" : "bg-black/55"
                }`}
                style={compact ? { top: "calc(env(safe-area-inset-top) + 92px)" } : undefined}
                aria-live={secondsLeft <= 10 ? "polite" : "off"}
              >
                <span className="live-dot" />
                Jonli
                <span className="tnum normal-case tracking-normal opacity-90">
                  · {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                </span>
              </div>
            )}

            {timeUp && (
              <div className="absolute inset-0 z-[5] grid place-items-center bg-black/70 backdrop-blur-[2px] p-6 text-center">
                <div className="max-w-[340px]">
                  <p className="display text-white text-[30px] leading-tight">Vaqt tugadi</p>
                  <p className="mt-2 text-[14px] leading-[1.6] text-white/75">
                    Jonli ko&apos;rish {LIVE_LIMIT_S} soniya davom etadi. Yana ko&apos;rmoqchi bo&apos;lsangiz, davom ettiring.
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button type="button" onClick={handleExtend} className="btn sm">
                      Yana {LIVE_LIMIT_S} soniya
                    </button>
                    <button type="button" onClick={handleClose} className="btn ghost sm text-white">
                      Yopish
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ---------- phone: product bar floating over the camera ---------- */}
        {compact && (
          <>
            <div
              className="absolute inset-x-0 top-0 z-10 flex items-center gap-3 px-4 pb-10 bg-gradient-to-b from-black/75 via-black/35 to-transparent"
              style={{ paddingTop: "calc(env(safe-area-inset-top) + 12px)" }}
            >
              <div className="relative w-[44px] shrink-0 aspect-[3/4] rounded-[4px] overflow-hidden bg-[color:var(--mist)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={product.image} alt="" className="absolute inset-0 w-full h-full object-cover mix-blend-multiply" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="display text-[19px] leading-tight truncate text-white">{product.name}</h2>
                <p className="mt-0.5 flex items-center gap-2 text-[13px] text-white/75" aria-live="polite">
                  <span className="tnum">${product.price}</span>
                  <span aria-hidden="true">·</span>
                  {liveNow && <span className="live-dot shrink-0" />}
                  <span className="truncate">{statusLabel}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Yopish"
                className="w-11 h-11 shrink-0 grid place-items-center rounded-full bg-black/45 backdrop-blur-sm text-white active:bg-white/20"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            {error && (
              <div
                className="absolute inset-x-4 z-10 rounded-[12px] bg-[rgba(60,20,16,0.85)] ring-1 ring-[rgba(224,120,109,0.45)] px-4 py-3 text-[14px] leading-[1.55] text-[#f3c3bd]"
                style={{ top: "calc(env(safe-area-inset-top) + 84px)" }}
              >
                {friendlyError(error)}
              </div>
            )}
          </>
        )}

        {/* ---------- side panel ---------- */}
        {!compact && (
        <aside className="relative h-full overflow-y-auto flex flex-col p-7 border-l border-[color:var(--line)]">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Yopish"
            className="absolute top-4 right-4 w-10 h-10 grid place-items-center rounded-full text-[color:var(--fg2)] hover:text-[color:var(--fg)] hover:bg-white/10 transition-colors"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>

          <div className="flex gap-4 items-start pr-10">
            <div className="relative w-[72px] shrink-0 aspect-[3/4] rounded-[3px] overflow-hidden bg-[color:var(--mist)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={product.image} alt="" className="absolute inset-0 w-full h-full object-cover mix-blend-multiply" />
            </div>
            <div className="min-w-0">
              <h2 className="display text-[26px] leading-[1.05] break-words">{product.name}</h2>
              <p className="mt-1.5 tnum text-[15px] text-[color:var(--fg2)]">${product.price}</p>
            </div>
          </div>

          <p
            className={`mt-6 flex items-center gap-2.5 text-[14px] ${
              error ? "text-[color:var(--danger)]" : "text-[color:var(--fg)]"
            }`}
            aria-live="polite"
          >
            {liveNow ? (
              <span className="live-dot shrink-0" />
            ) : (
              <span className="w-[7px] h-[7px] rounded-full bg-[color:var(--fg3)] shrink-0" />
            )}
            {statusLabel}
          </p>

          {zone === "full" && (
            <p className="mt-4 text-[13px] leading-[1.55] text-[color:var(--fg2)]">
              Bu kiyim uchun butun bo&apos;yingiz — boshdan oyoqqacha — ko&apos;rinishi kerak.
              Kameradan 2–3 metr uzoqlashing.
            </p>
          )}

          <ol className="mt-6 pt-6 border-t border-[color:var(--line)] flex flex-col gap-3.5">
            <li className={stepClass(1)}><i>1</i>Kamera</li>
            <li className={stepClass(2)}><i>2</i>Qolipga turish</li>
            <li className={stepClass(3)}><i>3</i>Jonli kiyib ko&apos;rish</li>
          </ol>

          {error && (
            <div className="mt-6 rounded-[12px] bg-[rgba(224,120,109,0.12)] ring-1 ring-[rgba(224,120,109,0.35)] px-4 py-3 text-[14px] leading-[1.55] text-[#f3c3bd]">
              {friendlyError(error)}
            </div>
          )}

          <div className="mt-auto pt-8">
            <button
              type="button"
              onClick={() => setShowPrompt(!showPrompt)}
              className="flex items-center gap-2 text-[13px] text-[color:var(--fg2)] hover:text-[color:var(--fg)] transition-colors"
              aria-expanded={showPrompt}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
                className={`transition-transform duration-300 ${showPrompt ? "rotate-90" : ""}`}
              >
                <path d="M9 6l6 6-6 6" />
              </svg>
              {showPrompt ? "Promptni yashirish" : "Promptni ko'rsatish"}
            </button>
            {showPrompt && (
              <div className="mt-3 flex flex-col gap-2">
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handlePromptSubmit();
                    }
                  }}
                  rows={3}
                  className="field resize-none leading-[1.5]"
                />
                <button type="button" onClick={handlePromptSubmit} className="btn sm self-start">
                  Qo&apos;llash
                </button>
              </div>
            )}
          </div>
        </aside>
        )}
      </div>
    </div>
  );
}

const STROKE = { fill: "none", strokeWidth: 2.5, vectorEffect: "non-scaling-stroke" } as const;

/**
 * Silhouette the person lines up with, drawn in the camera's own aspect.
 * "upper": head and shoulders (proportions match the checks in usePoseFraming:
 * centered, shoulders ~20–55% of width). "full": head to feet, for trousers
 * and shoes (nose-to-ankle span at least 55% of height, feet in frame).
 * Shapes are designed on a 400x300 board and scaled to the frame height.
 */
function FramingGuide({
  active,
  progress,
  zone,
  aspect,
}: {
  active: boolean;
  progress: number;
  zone: GarmentZone;
  aspect: number;
}) {
  const color = active ? "#8fd6a9" : "rgba(241,241,239,0.85)";
  const dash = active ? undefined : "8 6";
  const h = 400 / aspect;
  const u = h / 300;
  const place = `translate(200 0) scale(${u}) translate(-200 0)`;

  const shapes =
    zone === "full" ? (
      <>
        <ellipse cx="200" cy="40" rx="17" ry="21" />
        <path d="M200 63 C214 63 222 70 244 77 C257 82 262 94 262 110 L259 158 L246 158 L241 122 L236 164 L232 278 L206 278 L202 176 L198 176 L194 278 L168 278 L164 164 L159 122 L154 158 L141 158 L138 110 C138 94 143 82 156 77 C178 70 186 63 200 63 Z" />
      </>
    ) : (
      <>
        <ellipse cx="200" cy="95" rx="42" ry="54" />
        <path d="M70 300 C70 215 120 175 200 172 C280 175 330 215 330 300 Z" />
      </>
    );

  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none"
      viewBox={`0 0 400 ${h}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        <mask id="guide-cutout">
          <rect width="400" height={h} fill="white" />
          <g transform={place} fill="black">{shapes}</g>
        </mask>
      </defs>
      {/* Dim everything outside the template. */}
      <rect width="400" height={h} fill="rgba(0,0,0,0.35)" mask="url(#guide-cutout)" />
      <g transform={place} stroke={color} strokeDasharray={dash} {...STROKE}>
        {shapes}
      </g>
      {progress > 0 && progress < 1 && (
        <rect x="150" y="6" width={100 * progress} height="4" rx="2" fill="#8fd6a9" />
      )}
    </svg>
  );
}
