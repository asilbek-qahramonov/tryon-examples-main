"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Product, garmentZone } from "@/lib/products";

// Landing-page clothing rail: the pieces the store admin uploaded hang on a metal
// rail, turn to face the visitor on hover and come down into a detail view on
// click, with a link straight into live try-on. Physics run outside React; the
// loop writes styles directly so a frame never re-renders the tree.

const STAGE_W = 1200;
const MAX_PIECES = 10;
const HOVER_DELAY = 90;
const EASE = "cubic-bezier(.22,.9,.24,1)";
const HAT_RE = /beanie|\bcap\b|\bhat\b|kepka|shapka|panama|bosh kiyim/i;

interface Piece {
  product: Product;
  src: string;
  w: number;
  h: number;
}

interface Size {
  frontW: number;
  frontH: number;
  sideW: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const pad = (n: number) => String(n).padStart(2, "0");

// Product shots sit on a plain light background. Flood-fill that background from
// the edges to transparent (white parts inside the garment stay), then crop to
// the garment so it hangs right under the hook. Busy photos are left as they are.
async function cutout(url: string): Promise<{ src: string; w: number; h: number }> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const plain = { src: url, w: img.naturalWidth, h: img.naturalHeight };
  const k = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight));
  const W = Math.max(1, Math.round(img.naturalWidth * k));
  const H = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return plain;
  ctx.drawImage(img, 0, 0, W, H);
  const im = ctx.getImageData(0, 0, W, H);
  const d = im.data;

  const corners = [0, W - 1, (H - 1) * W, H * W - 1].map((i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]]);
  const alreadyCut = corners.every((cn) => cn[3] < 10);
  if (!alreadyCut) {
    const bg = [0, 1, 2].map((ch) => corners.reduce((s, cn) => s + cn[ch], 0) / 4);
    const spread = Math.max(...corners.map((cn) => Math.max(...[0, 1, 2].map((ch) => Math.abs(cn[ch] - bg[ch])))));
    if (spread > 24 || Math.min(...bg) < 190) return plain;
    const dist = (p: number) => Math.max(Math.abs(d[p] - bg[0]), Math.abs(d[p + 1] - bg[1]), Math.abs(d[p + 2] - bg[2]));
    const TH = 28;
    const SOFT = 64;
    const seen = new Uint8Array(W * H);
    const q = new Int32Array(W * H);
    let qh = 0;
    let qt = 0;
    const push = (i: number) => {
      if (seen[i]) return;
      if (dist(i * 4) < TH) {
        seen[i] = 1;
        q[qt++] = i;
      } else {
        seen[i] = 2;
      }
    };
    for (let x = 0; x < W; x++) {
      push(x);
      push((H - 1) * W + x);
    }
    for (let y = 0; y < H; y++) {
      push(y * W);
      push(y * W + W - 1);
    }
    while (qh < qt) {
      const i = q[qh++];
      d[i * 4 + 3] = 0;
      const x = i % W;
      if (x > 0) push(i - 1);
      if (x < W - 1) push(i + 1);
      if (i >= W) push(i - W);
      if (i < W * (H - 1)) push(i + W);
    }
    // feather the rim so the edge does not look cut with scissors
    for (let i = 0; i < W * H; i++) {
      if (seen[i] !== 2) continue;
      const t = dist(i * 4);
      if (t < SOFT) d[i * 4 + 3] = Math.round((255 * (t - TH)) / (SOFT - TH));
    }
    ctx.putImageData(im, 0, 0);
  }

  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (d[(y * W + x) * 4 + 3] > 16) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return plain;
  const cw = x1 - x0 + 1;
  const chh = y1 - y0 + 1;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = chh;
  out.getContext("2d")?.drawImage(c, x0, y0, cw, chh, 0, 0, cw, chh);
  return { src: out.toDataURL("image/webp", 0.92), w: cw, h: chh };
}

function layoutFor(pieces: Piece[]) {
  const base = pieces.map((pc) => {
    const ar = pc.w / pc.h;
    let h = HAT_RE.test(pc.product.name) ? 150 : 330;
    let w = ar * h;
    if (w > 360) {
      w = 360;
      h = w / ar;
    }
    return { w, h };
  });
  const gap = pieces.length > 7 ? 26 : 40;
  const side = base.map((b) => Math.max(36, b.w * 0.3));
  const sumSide = side.reduce((s, v) => s + v, 0);
  const maxDiff = Math.max(0, ...base.map((b, i) => b.w - side[i]));
  const f = Math.min(1, (STAGE_W - 40 - gap * pieces.length) / Math.max(1, sumSide + maxDiff));
  const sizes: Size[] = base.map((b, i) => ({ frontW: b.w * f, frontH: b.h * f, sideW: side[i] * f }));
  const maxH = Math.max(150, ...sizes.map((s) => s.frontH));
  return { gap, sizes, refH: 330 * f, stageH: Math.round(47 + 31 + maxH + 36) };
}

function Hook({ className }: { className?: string }) {
  const id = `hk${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const d = "M20 50V31C20 24 29.5 21.5 29.5 12.5C29.5 5 24.8 1.2 19.8 1.2C14.3 1.2 10.6 5 10.6 10.4";
  return (
    <svg className={className} viewBox="0 0 40 50" width="40" height="50" aria-hidden>
      <defs>
        <linearGradient id={id} x2="1">
          <stop offset="0" stopColor="#5d5e61" />
          <stop offset=".35" stopColor="#d9dadd" />
          <stop offset=".55" stopColor="#8c8d91" />
          <stop offset="1" stopColor="#4c4d50" />
        </linearGradient>
      </defs>
      <g fill="none" strokeLinecap="round">
        <path d={d} stroke="rgba(0,0,0,.18)" strokeWidth="3.6" transform="translate(.8 1.2)" />
        <path d={d} stroke="#56575a" strokeWidth="3.4" />
        <path d={d} stroke={`url(#${id})`} strokeWidth="2.4" />
        <path d={d} stroke="#f4f5f7" strokeOpacity=".75" strokeWidth=".7" transform="translate(-.5 -.3)" />
      </g>
    </svg>
  );
}

interface Engine {
  close: () => void;
  step: (dir: number) => void;
}

export function ClothingRail() {
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [view, setView] = useState(0);
  const layout = useMemo(() => (pieces && pieces.length ? layoutFor(pieces) : null), [pieces]);

  const rootRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const capName = useRef<HTMLSpanElement>(null);
  const capPrice = useRef<HTMLSpanElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const dHangRef = useRef<HTMLDivElement>(null);
  const dHookRef = useRef<HTMLDivElement>(null);
  const dImgRef = useRef<HTMLImageElement>(null);
  const wireRef = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);

  // Load the admin's catalog and cut each garment out of its background.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/products", { cache: "no-store" });
        const data: { products?: Product[] } = await res.json();
        const list = (data.products ?? []).slice(0, MAX_PIECES);
        // hats hang at the end of the rail, garments first
        list.sort((a, b) => Number(HAT_RE.test(a.name)) - Number(HAT_RE.test(b.name)));
        const out = await Promise.all(
          list.map(async (p) => {
            try {
              return { product: p, ...(await cutout(p.image)) };
            } catch {
              return null;
            }
          })
        );
        if (!cancelled) setPieces(out.filter((x): x is Piece => x !== null));
      } catch {
        if (!cancelled) setPieces([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!pieces || !layout) return;
    const root = rootRef.current!;
    const wrap = wrapRef.current!;
    const stage = stageRef.current!;
    const detail = detailRef.current!;
    const dHang = dHangRef.current!;
    const dHook = dHookRef.current!;
    const dImg = dImgRef.current!;
    const wire = wireRef.current!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gap = layout.gap;

    const items = layout.sizes.map((s, i) => {
      const el = itemRefs.current[i]!;
      return {
        el,
        swing: el.querySelector(".rl-swing") as HTMLDivElement,
        hook: el.querySelector(".rl-hook") as SVGSVGElement,
        img: el.querySelector(".rl-img") as HTMLImageElement,
        tag: el.querySelector(".rl-tag") as HTMLDivElement,
        str: el.querySelector(".rl-string path") as SVGPathElement,
        ...s,
        p: 0, pv: 0, x: 0, xv: 0, tx: 0, a: 0, av: 0, ta: -4, tav: 0, slot: 0, last: "",
      };
    });
    type Item = (typeof items)[number];

    let active = -1;
    let open = -1;
    let shown = false;
    let switching = false;
    let running = true;
    let visible = true;
    let raf = 0;
    let prev = performance.now();
    let scale = 1;
    let lastX: number | null = null;
    let captionTimer = 0;
    let pending = -1;
    let pendingTimer = 0;
    const timers: number[] = [];

    function setActive(i: number) {
      if (i === active) return;
      active = i;
      items.forEach((it, j) => it.el.setAttribute("aria-pressed", String(j === i)));
      captionRef.current?.classList.add("swap");
      clearTimeout(captionTimer);
      captionTimer = window.setTimeout(() => {
        const p = pieces![i].product;
        if (capName.current) capName.current.textContent = p.name;
        if (capPrice.current) capPrice.current.textContent = `$${p.price}`;
        captionRef.current?.classList.remove("swap");
      }, 180);
    }

    function layoutTargets() {
      const widths = items.map((it) => lerp(it.sideW, it.frontW, clamp(it.p, 0, 1)) + gap);
      let x = (STAGE_W - widths.reduce((s, w) => s + w, 0)) / 2;
      items.forEach((it, i) => {
        it.slot = widths[i];
        it.tx = x + widths[i] / 2;
        x += widths[i];
      });
    }

    function render(it: Item) {
      const e = clamp(it.p, 0, 1.05);
      const t = clamp(e, 0, 1);
      const ang = reduce ? 0 : it.a;
      const key = `${it.x.toFixed(2)}|${e.toFixed(4)}|${ang.toFixed(3)}|${it.ta.toFixed(3)}`;
      if (key === it.last) return;
      it.last = key;
      const w = lerp(it.sideW, it.frontW, t);
      it.el.style.width = `${w}px`;
      it.el.style.transform = `translate3d(${it.x - w / 2}px,0,0)`;
      it.swing.style.transform = `rotate(${ang}deg)`;
      it.img.style.transform = `rotateY(${(1 - e) * -72}deg)`;
      it.img.style.filter = `brightness(${(0.82 + 0.18 * smooth(0, 1, e)).toFixed(3)})`;
      it.hook.style.transform = `rotateY(${(1 - t) * 78}deg)`;
      const ex = lerp(it.sideW / 2 + 12, it.frontW * 0.3 + 18, t);
      const ey = lerp(58, 50, t);
      it.tag.style.transform = `translate3d(${ex}px,${ey}px,0) rotate(${reduce ? -4 : it.ta}deg)`;
      it.str.setAttribute("d", `M0 36Q${ex / 2} ${Math.max(36, ey) + 12} ${ex} ${ey}`);
    }

    function frame(now: number) {
      const steps = Math.min(4, Math.round((now - prev) / 16.67) || 1);
      prev = now;
      for (let s = 0; s < steps; s++) {
        items.forEach((it, i) => {
          it.pv = (it.pv + ((i === active ? 1 : 0) - it.p) * 0.08) * 0.72;
          it.p += it.pv;
        });
        layoutTargets();
        items.forEach((it) => {
          const before = it.xv;
          it.xv = (it.xv + (it.tx - it.x) * 0.07) * 0.76;
          it.x += it.xv;
          it.av = (it.av - (it.xv - before) * 0.03 - it.a * 0.03) * 0.9;
          it.a = clamp(it.a + it.av, -5, 5);
          it.tav = (it.tav + (-it.a * 0.5 - 4 - it.ta) * 0.06) * 0.84;
          it.ta = clamp(it.ta + it.tav, -20, 20);
        });
      }
      items.forEach(render);
      raf = running && visible ? requestAnimationFrame(frame) : 0;
    }

    function start() {
      if (raf || !running || !visible) return;
      prev = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function sizeDetail(i: number) {
      const it = items[i];
      const small = innerWidth <= 860;
      let H = Math.round(Math.min(innerHeight * (small ? 0.5 : 0.62), 620) * clamp(it.frontH / layout!.refH, 0.42, 1));
      let W = (it.frontW / it.frontH) * H;
      const maxW = innerWidth * (small ? 0.82 : 0.44);
      if (W > maxW) {
        H *= maxW / W;
        W = maxW;
      }
      const r = H / it.frontH;
      dImg.style.cssText = `height:${H}px;width:${W}px;left:${-W / 2}px`;
      const svg = dHook.querySelector("svg");
      svg?.setAttribute("width", String(40 * r));
      svg?.setAttribute("height", String(50 * r));
      dHook.style.cssText = `left:${-20 * r}px;top:${-47 * r}px`;
      wire.style.top = `calc(${-46 * r}px - 100vh)`;
    }

    function flight(railRect: DOMRect, viewRect: DOMRect, toRail: boolean, duration: number) {
      const s = railRect.width / viewRect.width;
      const dx = railRect.left + railRect.width / 2 - (viewRect.left + viewRect.width / 2);
      const dy = railRect.top - viewRect.top;
      const onRail = { transform: `translate(${dx}px,${dy}px) scale(${s})` };
      const inView = { transform: "none" };
      return dHang.animate(toRail ? [inView, onRail] : [onRail, inView], {
        duration,
        easing: EASE,
        fill: toRail ? "forwards" : "none",
      });
    }

    function openDetail(i: number) {
      if (open !== -1) return;
      open = i;
      setActive(i);
      setView(i);
      const it = items[i];
      timers.push(
        window.setTimeout(() => {
          if (open !== i) return;
          shown = true;
          sizeDetail(i);
          const railRect = it.img.getBoundingClientRect();
          detail.style.visibility = "visible";
          detail.setAttribute("aria-hidden", "false");
          detail.scrollTop = 0;
          root.classList.add("is-open");
          document.documentElement.style.overflow = "hidden";
          it.el.classList.add("taken");
          if (!reduce) {
            flight(railRect, dImg.getBoundingClientRect(), false, 950);
            wire.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], {
              duration: 700,
              delay: 150,
              easing: EASE,
              fill: "backwards",
            });
            dHang.animate([{ rotate: "0deg" }, { rotate: "1.2deg" }, { rotate: "-.5deg" }, { rotate: "0deg" }], {
              duration: 1100,
              delay: 850,
              easing: "ease-out",
              composite: "add",
            });
          }
          running = false;
          closeRef.current?.focus({ preventScroll: true });
        }, it.p > 0.85 ? 40 : 320)
      );
    }

    function closeDetail() {
      if (open === -1) return;
      if (!shown) {
        open = -1;
        return;
      }
      shown = false;
      const it = items[open];
      running = true;
      start();
      const viewRect = dImg.getBoundingClientRect();
      root.classList.remove("is-open");
      detail.setAttribute("aria-hidden", "true");
      document.documentElement.style.overflow = "";
      requestAnimationFrame(() => {
        detail.classList.add("flying");
        const anim = reduce ? null : flight(it.img.getBoundingClientRect(), viewRect, true, 750);
        const wireAnim = reduce
          ? null
          : wire.animate([{ transform: "scaleY(1)", opacity: 1 }, { transform: "scaleY(0)", opacity: 0 }], {
              duration: 380,
              easing: "ease-in",
              fill: "forwards",
            });
        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          it.el.classList.remove("taken");
          detail.style.visibility = "hidden";
          detail.classList.remove("flying");
          anim?.cancel();
          wireAnim?.cancel();
          open = -1;
        };
        if (anim) {
          anim.onfinish = done;
          timers.push(window.setTimeout(done, 900));
        } else {
          done();
        }
      });
    }

    function switchTo(target: number) {
      if (!shown || switching) return;
      const j = (target + items.length) % items.length;
      if (j === open) return;
      switching = true;
      const dir = j > open ? 1 : -1;
      items[open].el.classList.remove("taken");
      items[j].el.classList.add("taken");
      setActive(j);
      items.forEach((it, k) => {
        it.p = k === j ? 1 : 0;
        it.pv = 0;
      });
      layoutTargets();
      items.forEach((it) => {
        it.x = it.tx;
        it.xv = 0;
        it.last = "";
        render(it);
      });
      open = j;
      const card = cardRef.current!;
      const out = dHang.animate([{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: `${-60 * dir}px 0` }], {
        duration: 260,
        easing: "ease-in",
        fill: "forwards",
      });
      const dim = card.animate([{ opacity: 1 }, { opacity: 0.35 }], { duration: 200, fill: "forwards" });
      out.finished.then(() => {
        setView(j);
        sizeDetail(j);
        out.cancel();
        dim.cancel();
        dHang.animate([{ opacity: 0, translate: `${70 * dir}px 0` }, { opacity: 1, translate: "0 0" }], {
          duration: 520,
          easing: EASE,
        });
        card.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 350 });
        switching = false;
      });
    }

    engine.current = { close: closeDetail, step: (dir) => switchTo(open + dir) };

    const onDocMove = (e: PointerEvent) => {
      if (open !== -1 || (!e.movementX && !e.movementY)) return;
      const el = (e.target as Element | null)?.closest?.(".rl-item");
      const idx = el ? items.findIndex((it) => it.el === el) : -1;
      if (idx === -1 || idx === active) {
        pending = -1;
        clearTimeout(pendingTimer);
      } else if (idx !== pending) {
        pending = idx;
        clearTimeout(pendingTimer);
        pendingTimer = window.setTimeout(() => {
          setActive(pending);
          pending = -1;
        }, HOVER_DELAY);
      }
    };
    const onStageMove = (e: PointerEvent) => {
      const mx = (e.clientX - stage.getBoundingClientRect().left) / scale;
      const dx = lastX === null ? 0 : clamp(mx - lastX, -30, 30);
      lastX = mx;
      items.forEach((it) => {
        const near = 1 - Math.abs(mx - it.x) / Math.max(50, it.slot / 2);
        if (near > 0) it.av += dx * 0.006 * near;
      });
    };
    const onStageLeave = () => (lastX = null);
    const onKey = (e: KeyboardEvent) => {
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (open !== -1) {
        if (e.key === "Escape") closeDetail();
        if (step) switchTo(open + step);
      } else if (step && stage.contains(document.activeElement)) {
        const next = (active + step + items.length) % items.length;
        setActive(next);
        items[next].el.focus({ preventScroll: true });
      }
    };
    const clickers = items.map((it, i) => {
      const onClick = () => openDetail(i);
      const onFocus = () => setActive(i);
      it.el.addEventListener("click", onClick);
      it.el.addEventListener("focus", onFocus);
      return () => {
        it.el.removeEventListener("click", onClick);
        it.el.removeEventListener("focus", onFocus);
      };
    });

    function fit() {
      scale = Math.min(1, (wrap.clientWidth - 16) / STAGE_W);
      stage.style.transform = `scale(${scale})`;
      wrap.style.height = `${layout!.stageH * scale}px`;
      if (shown) sizeDetail(open);
    }

    document.addEventListener("pointermove", onDocMove);
    document.addEventListener("keydown", onKey);
    stage.addEventListener("pointermove", onStageMove);
    stage.addEventListener("pointerleave", onStageLeave);
    addEventListener("resize", fit);
    fit();

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      start();
    });
    io.observe(wrap);

    const first = Math.floor((items.length - 1) / 2);
    setActive(first);
    layoutTargets();
    items.forEach((it, i) => {
      it.x = it.tx + (reduce ? 0 : 600 + i * 50);
    });
    start();

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(captionTimer);
      clearTimeout(pendingTimer);
      timers.forEach(clearTimeout);
      clickers.forEach((off) => off());
      document.removeEventListener("pointermove", onDocMove);
      document.removeEventListener("keydown", onKey);
      stage.removeEventListener("pointermove", onStageMove);
      stage.removeEventListener("pointerleave", onStageLeave);
      removeEventListener("resize", fit);
      io.disconnect();
      document.documentElement.style.overflow = "";
      engine.current = null;
    };
  }, [pieces, layout]);

  const n = pieces?.length ?? 0;
  const cur = pieces?.[view];
  const zone = cur ? (garmentZone(cur.product) === "full" ? "Butun gavda" : "Ustki qism") : "";

  return (
    <div className="rl" ref={rootRef}>
      <div className="rl-rack">
        <div className="rl-wrap" ref={wrapRef} style={layout ? undefined : { height: 260 }}>
          <div className="rl-stage" ref={stageRef} style={{ height: layout?.stageH ?? 260 }}>
            <div className="rl-rail">
              <span className="rl-bracket left" />
              <span className="rl-bracket right" />
            </div>
            <div className="rl-items">
              {pieces?.map((pc, i) => {
                const s = layout!.sizes[i];
                return (
                  <button
                    key={pc.product.id}
                    ref={(el) => {
                      itemRefs.current[i] = el;
                    }}
                    type="button"
                    className="rl-item"
                    style={{ zIndex: 20 - i, height: s.frontH + 44 }}
                    aria-label={`${pc.product.name}, $${pc.product.price}`}
                  >
                    <div className="rl-swing">
                      <div className="rl-hook-wrap">
                        <Hook className="rl-hook" />
                      </div>
                      <div className="rl-views">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          className="rl-img"
                          src={pc.src}
                          alt=""
                          draggable={false}
                          style={{ width: s.frontW, height: s.frontH, left: -s.frontW / 2 }}
                        />
                      </div>
                      <svg className="rl-string" aria-hidden>
                        <path d="" />
                      </svg>
                      <div className="rl-tag">
                        <div className="rl-card">
                          <i className="rl-eyelet" />
                          <span className="no">No. {pad(i + 1)}</span>
                          <span className="price">
                            <sup>$</sup>
                            {pc.product.price}
                          </span>
                          <span className="meta">Jonli</span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            {!pieces && <p className="rl-empty">Kiyimlar ilinmoqda…</p>}
            {pieces && pieces.length === 0 && <p className="rl-empty">Admin hali kiyim yuklamagan</p>}
          </div>
        </div>
        <div className="rl-caption" ref={captionRef}>
          <span ref={capName} />
          <span className="rl-cap-price" ref={capPrice} />
        </div>
        <p className="rl-hint">Kiyim ustiga olib boring, u sizga o&apos;giriladi. Bosing va jonli kiyib ko&apos;ring.</p>
      </div>

      <section className="rl-detail" ref={detailRef} aria-hidden="true">
        <button className="rl-close" ref={closeRef} type="button" aria-label="Ilgichga qaytish" onClick={() => engine.current?.close()}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>

        <div className="rl-info">
          <div className="rl-label" ref={cardRef}>
            <div className="cl-head">
              <span>
                No. <b>{pad(view + 1)}</b> / {pad(n)}
              </span>
              <span className="cl-price">{cur ? `$${cur.product.price}` : ""}</span>
            </div>
            <h2 className="cl-title">{cur?.product.name}</h2>
            <p className="cl-desc">
              Sotib olishdan oldin kameraga qarang: SnapFit bu kiyimni jonli videoda sizga kiydirib beradi. Telefon, noutbuk
              yoki do&apos;kondagi ekranda ishlaydi.
            </p>
            <dl className="cl-specs">
              <div>
                <dt>Kiyim turi</dt>
                <dd>{zone}</dd>
              </div>
              <div>
                <dt>Kiyib ko&apos;rish</dt>
                <dd>Jonli video yoki rasm</dd>
              </div>
              <div>
                <dt>Kerak</dt>
                <dd>Faqat kamera</dd>
              </div>
            </dl>
            <a className="cl-add" href={cur ? `/shop?try=${encodeURIComponent(cur.product.id)}` : "/shop"}>
              <span>Jonli kiyib ko&apos;rish</span>
              <span className="add-end">
                <span>{cur ? `$${cur.product.price}` : ""}</span>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                  <path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </a>
            <a className="cl-more" href="/shop">
              Butun katalogni ko&apos;rish
            </a>
          </div>
          <div className="rl-pager">
            <button type="button" aria-label="Oldingi kiyim" onClick={() => engine.current?.step(-1)}>
              &larr;
            </button>
            <span>
              {pad(view + 1)} / {pad(n)}
            </span>
            <button type="button" aria-label="Keyingi kiyim" onClick={() => engine.current?.step(1)}>
              &rarr;
            </button>
          </div>
        </div>

        <div className="rl-dstage">
          <span className="rl-dnum" aria-hidden>
            {pad(view + 1)}
          </span>
          <div className="rl-dhang" ref={dHangRef}>
            <div className="rl-wire" ref={wireRef} />
            <div className="rl-dhook" ref={dHookRef}>
              <Hook />
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="rl-dimg" ref={dImgRef} src={cur?.src || undefined} alt={cur?.product.name ?? ""} draggable={false} />
          </div>
        </div>
      </section>
    </div>
  );
}
