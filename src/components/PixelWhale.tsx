import React, { memo, useCallback, useEffect, useId, useRef, useState } from 'react';

interface PixelWhaleProps {
  size?: number;
  className?: string;
  facing?: 'right' | 'left';
  happy?: boolean;
  showSpout?: boolean;
  interactive?: boolean;
  animated?: boolean;
  onJump?: () => void;
  label?: string;
}

/**
 * Smooth sculpted Coral Dark Material 3 Beluga whale mascot (Delphinapterus leucas).
 * Features authentic beluga proportions: bulbous melon forehead, smooth dorsal line
 * (no dorsal fin), gentle smile, paddling pectoral flipper, animated tail flukes,
 * blinking/happy eye expressions, and an animated droplet spout.
 */
export const PixelWhale: React.FC<PixelWhaleProps> = memo(({
  size = 76,
  className = '',
  facing = 'right',
  happy = false,
  showSpout = true,
  interactive = false,
  animated,
  onJump,
  label = 'Beluga mascot',
}) => {
  const uid = useId().replace(/:/g, '');
  const [frame, setFrame] = useState(0);
  const [localJump, setLocalJump] = useState(false);
  const shouldAnimate = animated ?? size >= 32;

  useEffect(() => {
    if (!shouldAnimate) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setFrame((f) => (f + 1) % 8);
    }, 460);
    return () => window.clearInterval(id);
  }, [shouldAnimate]);

  const tailDown = frame % 4 >= 2;
  const spoutPhase = frame % 6;
  const isBlinking = frame === 7 && !happy && !localJump;
  const isJoyful = happy || localJump;

  const triggerJump = useCallback(() => {
    if (!interactive && !onJump) return;
    setLocalJump(true);
    onJump?.();
    window.setTimeout(() => setLocalJump(false), 700);
  }, [interactive, onJump]);

  const width = size;
  const height = Math.round((size * 16) / 28);

  const bodyGradId = `beluga-body-${uid}`;
  const bellyGradId = `beluga-belly-${uid}`;
  const tailPath = tailDown
    ? 'M 28 36 C 20 32, 13 24, 7 24 C 11 30, 15 35, 19 38 C 14 42, 10 47, 7 53 C 14 51, 21 45, 28 41 Z'
    : 'M 28 34 C 19 29, 13 19, 7 18 C 11 25, 15 31, 19 35 C 14 38, 9 42, 6 48 C 13 47, 20 42, 28 39 Z';
  const flipperPath = tailDown
    ? 'M 69 41 C 65 48, 67 55.5, 74 55.5 C 78 55.5, 80 49.5, 77 42.5'
    : 'M 69 40 C 66 47, 69 54, 76 54.5 C 80 54.5, 81 48.5, 77 42';

  const svg = (
    <svg
      width={width}
      height={height}
      viewBox="0 0 112 64"
      role="img"
      aria-label={label}
      className={`block shrink-0 select-none transition-transform duration-150 ${
        facing === 'left' ? '-scale-x-100' : ''
      } ${localJump ? 'animate-whale-breach' : ''} ${className}`}
    >
      <defs>
        <linearGradient id={bodyGradId} x1="0%" y1="0%" x2="10%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="68%" stopColor="#FFF2EF" />
          <stop offset="100%" stopColor="#FFD9D2" />
        </linearGradient>
        <linearGradient id={bellyGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFE4DF" stopOpacity="0" />
          <stop offset="100%" stopColor="#FFB8AE" stopOpacity="0.48" />
        </linearGradient>
      </defs>

      {/* Smooth curved water spout above the blowhole */}
      {showSpout && (isJoyful || spoutPhase === 0) && (
        <g>
          <path
            d="M 75 16 Q 74.5 11, 75 7.5"
            fill="none"
            stroke="var(--md-primary-soft)"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx="75" cy="5" r="1.7" fill="var(--md-primary)" opacity="0.9" />
        </g>
      )}
      {showSpout && (isJoyful || spoutPhase === 1) && (
        <g>
          <path
            d="M 75 15.5 Q 72 8, 65.5 4.5"
            fill="none"
            stroke="var(--md-primary-soft)"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path
            d="M 75 15.5 Q 78 8, 84.5 4.5"
            fill="none"
            stroke="var(--md-primary-soft)"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx="63.5" cy="3.8" r="1.8" fill="var(--md-primary)" />
          <circle cx="86.5" cy="3.8" r="1.8" fill="var(--md-primary)" />
          <circle cx="75" cy="5.5" r="1.4" fill="#FFF2EF" opacity="0.9" />
        </g>
      )}
      {showSpout && !isJoyful && spoutPhase === 2 && (
        <g opacity="0.65">
          <circle cx="63" cy="6.5" r="1.5" fill="var(--md-primary-soft)" />
          <circle cx="87" cy="6.5" r="1.5" fill="var(--md-primary-soft)" />
          <circle cx="75" cy="3.5" r="1.2" fill="#FFF2EF" />
        </g>
      )}

      {/* Subtle far-side flipper for layered depth */}
      <path
        d="M 83 43 C 82 48.5, 85 52, 89.5 50.5 C 91.5 49.5, 91 45.5, 88.5 43"
        fill="#FFDAD4"
        stroke="var(--md-primary)"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />

      {/* Animated tail flukes */}
      <path
        d={tailPath}
        fill={`url(#${bodyGradId})`}
        stroke="var(--md-primary)"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />

      {/* Sculpted Beluga body with iconic rounded melon & smooth finless back */}
      <path
        d="M 26 35 C 36 27, 50 18, 68 17.5 C 74 17.5, 76 19, 79 18 C 85 15.5, 95 18, 98.5 27 C 100.5 32, 103 34.5, 103.5 37.5 C 104 40.5, 100.5 43, 95 44 C 84 46.5, 62 49.5, 44 47.5 C 34 46.5, 29 42, 26 35 Z"
        fill={`url(#${bodyGradId})`}
        stroke="var(--md-primary)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      {/* Soft coral underbelly shading */}
      <path
        d="M 32 41 C 44 46, 74 47, 96 42.5 C 88 45.5, 64 48.8, 44 47 C 36 46, 32.5 43.5, 32 41 Z"
        fill={`url(#${bellyGradId})`}
      />

      {/* Melon forehead highlight & blowhole */}
      <ellipse
        cx="89"
        cy="23.5"
        rx="4.8"
        ry="2.2"
        transform="rotate(-18 89 23.5)"
        fill="#FFFFFF"
        opacity="0.85"
      />
      <ellipse cx="75" cy="18.2" rx="2.1" ry="0.8" fill="#5D3530" opacity="0.45" />

      {/* Front paddling pectoral flipper */}
      <path
        d={flipperPath}
        fill={`url(#${bodyGradId})`}
        stroke="var(--md-primary)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Expressive eye (open with catchlight, blink, or joyful arc) */}
      {isJoyful ? (
        <path
          d="M 85.4 33.8 Q 88.5 30, 91.6 33.8"
          fill="none"
          stroke="#1E1414"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      ) : isBlinking ? (
        <path
          d="M 85.6 33.2 Q 88.5 35, 91.4 33.2"
          fill="none"
          stroke="#1E1414"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : (
        <g>
          <circle cx="88.5" cy="33" r="2.75" fill="#1E1414" />
          <circle cx="89.5" cy="31.9" r="0.95" fill="#FFFFFF" />
        </g>
      )}

      {/* Coral cheek blush & warm friendly smile */}
      <ellipse cx="83.4" cy="37.6" rx="3.1" ry="1.7" fill="#FF8A7A" opacity="0.62" />
      <path
        d="M 94.8 39.3 Q 98.8 41.2, 102.2 38.6"
        fill="none"
        stroke="#8A3E36"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );

  if (!interactive) {
    return svg;
  }

  return (
    <button
      type="button"
      onClick={triggerJump}
      aria-label="Tap the beluga to make it jump"
      className="cursor-pointer rounded-full bg-transparent p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)]"
    >
      {svg}
    </button>
  );
});

interface SplashItem {
  id: number;
  x: number;
  kind: 'bubble' | 'heart';
}

interface PixelWhalePlaygroundProps {
  /** Optional 0..1 progress value; when provided the beluga glides near the progress head */
  progress?: number;
  height?: 'sm' | 'md';
  statusText?: string;
  className?: string;
  onPlay?: () => void;
}

/**
 * Interactive ocean playground where the Coral Dark Beluga swims,
 * turns smoothly at the edges, spouts water, and jumps with bubbles & hearts when tapped.
 */
export const PixelWhalePlayground: React.FC<PixelWhalePlaygroundProps> = ({
  progress,
  height = 'sm',
  statusText,
  className = '',
  onPlay,
}) => {
  const [posX, setPosX] = useState(18);
  const [dir, setDir] = useState<1 | -1>(1);
  const [jumping, setJumping] = useState(false);
  const [splashes, setSplashes] = useState<SplashItem[]>([]);

  const posRef = useRef(posX);
  const dirRef = useRef(dir);
  const progressRef = useRef(progress);
  posRef.current = posX;
  dirRef.current = dir;
  progressRef.current = progress;

  // Gentle autonomous swimming when not pinned to download progress
  useEffect(() => {
    if (progress !== undefined) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setPosX((prev) => {
        const speed = jumping ? 4.2 : 2.2;
        const next = prev + dirRef.current * speed;
        if (next >= 82) {
          dirRef.current = -1;
          setDir(-1);
          return 82;
        }
        if (next <= 14) {
          dirRef.current = 1;
          setDir(1);
          return 14;
        }
        return next;
      });
    }, 180);
    return () => window.clearInterval(id);
  }, [jumping, progress]);

  // Spawn ambient bubbles behind the beluga
  useEffect(() => {
    const id = window.setInterval(() => {
      const bubbleId = Date.now() + Math.random();
      const basePos =
        progressRef.current !== undefined
          ? Math.min(86, Math.max(12, Math.round(progressRef.current * 100)))
          : posRef.current;
      const offset = progressRef.current !== undefined ? -7 : dirRef.current === 1 ? -7 : 7;
      setSplashes((prev) => [
        ...prev.slice(-7),
        { id: bubbleId, x: Math.max(6, Math.min(92, basePos + offset)), kind: 'bubble' },
      ]);
      window.setTimeout(() => {
        setSplashes((prev) => prev.filter((s) => s.id !== bubbleId));
      }, 1450);
    }, 850);
    return () => window.clearInterval(id);
  }, []);

  const handlePlay = useCallback(() => {
    setJumping(true);
    onPlay?.();
    const basePos =
      progressRef.current !== undefined
        ? Math.min(86, Math.max(12, Math.round(progressRef.current * 100)))
        : posRef.current;
    const burst = [0, 1, 2].map((i) => ({
      id: Date.now() + Math.random() + i,
      x: Math.min(88, Math.max(10, basePos + (i - 1) * 7)),
      kind: i === 1 ? ('heart' as const) : ('bubble' as const),
    }));
    setSplashes((prev) => [...prev.slice(-6), ...burst]);
    window.setTimeout(() => setJumping(false), 720);
    window.setTimeout(() => {
      const ids = new Set(burst.map((b) => b.id));
      setSplashes((prev) => prev.filter((s) => !ids.has(s.id)));
    }, 1250);
  }, [onPlay]);

  const displayX =
    progress !== undefined ? Math.min(86, Math.max(12, Math.round(progress * 100))) : posX;
  const displayDir: 1 | -1 = progress !== undefined ? 1 : dir;
  const whaleSize = height === 'md' ? 148 : 96;
  const containerHeight = height === 'md' ? 'h-36' : 'h-20';

  const wavePath = (
    <>
      <path
        d="M0 3.5 Q 15 0.5, 30 3.5 T 60 3.5 T 90 3.5 T 120 3.5 V 8 H 0 Z"
        fill="var(--md-primary-soft)"
        opacity="0.45"
      />
      <path
        d="M0 4.8 Q 12 2.2, 24 4.8 T 48 4.8 T 72 4.8 T 96 4.8 T 120 4.8 V 8 H 0 Z"
        fill="var(--md-primary)"
        opacity="0.32"
      />
    </>
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handlePlay}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handlePlay();
        }
      }}
      aria-label="Interactive beluga playground — tap to make the beluga jump"
      className={`group relative w-full cursor-pointer select-none overflow-hidden rounded-2xl bg-[var(--md-surface-low)] border border-[var(--md-border-subtle)] ${containerHeight} ${className}`}
    >
      {/* Smooth progress fill */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--md-primary-container)] transition-all duration-200"
        style={{
          width:
            progress !== undefined
              ? `${Math.max(6, Math.round(progress * 100))}%`
              : '0%',
        }}
      />

      {/* Ambient bubbles & tap hearts */}
      {splashes.map((s) => (
        <span
          key={s.id}
          style={{ left: `${s.x}%` }}
          className={`pointer-events-none absolute bottom-6 -translate-x-1/2 ${
            s.kind === 'heart' ? 'animate-whale-heart' : 'animate-whale-bubble'
          }`}
          aria-hidden="true"
        >
          {s.kind === 'heart' ? (
            <svg width="14" height="12" viewBox="0 0 24 22">
              <path
                d="M12 20.4C12 20.4 2 13.8 2 6.8C2 3.5 4.6 1 7.8 1C9.8 1 11.4 2 12 3.4C12.6 2 14.2 1 16.2 1C19.4 1 22 3.5 22 6.8C22 13.8 12 20.4 12 20.4Z"
                fill="var(--md-primary)"
              />
            </svg>
          ) : (
            <svg width="8" height="8" viewBox="0 0 12 12">
              <circle
                cx="6"
                cy="6"
                r="4.5"
                fill="var(--md-primary-soft)"
                fillOpacity="0.45"
                stroke="var(--md-primary-soft)"
                strokeWidth="1.2"
              />
              <circle cx="4.5" cy="4.2" r="1.2" fill="#FFFFFF" opacity="0.8" />
            </svg>
          )}
        </span>
      ))}

      {/* Swimming sculpted beluga */}
      <div
        className="pointer-events-none absolute transition-[left] duration-150 ease-linear"
        style={{
          left: `${displayX}%`,
          bottom: height === 'md' ? '18px' : '10px',
          transform: 'translateX(-50%)',
        }}
      >
        <div className={jumping ? 'animate-whale-breach' : 'animate-whale-bob'}>
          <PixelWhale
            size={whaleSize}
            facing={displayDir === 1 ? 'right' : 'left'}
            happy={jumping}
            showSpout
          />
        </div>
      </div>

      {/* Seamless scrolling coral waves along the bottom */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 overflow-hidden opacity-80">
        <div className="animate-whale-wave flex w-[200%]">
          <svg
            className="h-3 w-1/2 shrink-0"
            viewBox="0 0 120 8"
            preserveAspectRatio="none"
          >
            {wavePath}
          </svg>
          <svg
            className="h-3 w-1/2 shrink-0"
            viewBox="0 0 120 8"
            preserveAspectRatio="none"
          >
            {wavePath}
          </svg>
        </div>
      </div>

      {/* Optional subtle status caption */}
      {statusText && (
        <div className="font-md-mono pointer-events-none absolute right-2.5 top-2 rounded-full border border-[var(--md-border-subtle)] bg-[var(--md-surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--md-on-surface-var)] opacity-90 transition-opacity group-hover:opacity-100">
          {statusText}
        </div>
      )}
    </div>
  );
};

interface FloatingFX {
  id: number;
  x: number;
  y: number;
  kind: 'bubble' | 'heart';
}

export type WhaleBehavior = 'auto' | 'sit' | 'roam';

interface RoamingPixelWhaleProps {
  visible?: boolean;
  behavior?: WhaleBehavior;
  onChangeBehavior?: (next: WhaleBehavior) => void;
  composerRef: React.RefObject<HTMLElement | null>;
  isBusy?: boolean;
  isDownloading?: boolean;
}

const WHALE_W = 196;
const WHALE_H = 112;
const BELLY_OFFSET_Y = 84;

/**
 * Live interactive Beluga companion that roams freely around the app
 * and perches/rests right on top of the bottom message bar.
 * Users can tap it to jump, drag it anywhere (snaps onto the message bar),
 * or double-click to toggle between sitting on the bar and swimming freely.
 */
export const RoamingPixelWhale: React.FC<RoamingPixelWhaleProps> = memo(({
  visible = true,
  behavior = 'auto',
  onChangeBehavior,
  composerRef,
  isBusy = false,
  isDownloading = false,
}) => {
  const whaleBoxRef = useRef<HTMLDivElement | null>(null);
  const [facing, setFacing] = useState<'right' | 'left'>('right');
  const [perched, setPerched] = useState(true);
  const [jumping, setJumping] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fx, setFx] = useState<FloatingFX[]>([]);

  const posRef = useRef({ x: 320, y: 500 });
  const targetRef = useRef({ x: 320, y: 500 });
  const modeRef = useRef<'perch' | 'swim'>('perch');
  const perchRatioRef = useRef(0.76);
  const phaseTimerRef = useRef(4.2);
  const swimsLeftRef = useRef(2);
  const bobPhaseRef = useRef(0);
  const facingRef = useRef<'right' | 'left'>('right');
  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const reducedMotionRef = useRef(false);
  const composerRectRef = useRef<DOMRect | null>(null);
  const lastTransformRef = useRef('');

  const measureComposerRect = useCallback(() => {
    const el = composerRef.current;
    composerRectRef.current = el ? el.getBoundingClientRect() : null;
  }, [composerRef]);

  const spawnFx = useCallback((x: number, y: number, kind: 'bubble' | 'heart', count = 1) => {
    const items: FloatingFX[] = Array.from({ length: count }, (_, i) => ({
      id: Date.now() + Math.random() + i,
      x: x + (count === 1 ? 0 : (i - (count - 1) / 2) * 18),
      y: y + (kind === 'heart' ? -6 : 6),
      kind,
    }));
    setFx((prev) => [...prev.slice(-8), ...items]);
    window.setTimeout(() => {
      const ids = new Set(items.map((it) => it.id));
      setFx((prev) => prev.filter((it) => !ids.has(it.id)));
    }, 1350);
  }, []);

  const getComposerPerchTarget = useCallback(
    (ratio?: number, forceMeasure = false) => {
      if (forceMeasure || (!composerRectRef.current && composerRef.current)) {
        measureComposerRect();
      }
      const r = composerRef.current ? composerRectRef.current : null;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (!r || r.width === 0) {
        return { x: Math.max(24, vw - WHALE_W - 28), y: Math.max(24, vh - WHALE_H - 22) };
      }
      const clampedRatio = Math.min(0.86, Math.max(0.14, ratio ?? perchRatioRef.current));
      const x = r.left + r.width * clampedRatio - WHALE_W / 2;
      const y = r.top - BELLY_OFFSET_Y;
      return {
        x: Math.max(12, Math.min(vw - WHALE_W - 12, x)),
        y: Math.max(16, Math.min(vh - WHALE_H - 12, y)),
      };
    },
    [composerRef, measureComposerRect],
  );

  const pickRandomSwimTarget = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minX = 24;
    const maxX = Math.max(minX + 40, vw - WHALE_W - 24);
    const minY = 72;
    const maxY = Math.max(minY + 40, vh - 150);
    return {
      x: minX + Math.random() * (maxX - minX),
      y: minY + Math.random() * (maxY - minY),
    };
  }, []);

  const applyTransform = useCallback((x: number, y: number, tiltDeg = 0) => {
    const el = whaleBoxRef.current;
    if (!el) return;
    const next = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) rotate(${tiltDeg.toFixed(1)}deg)`;
    if (next === lastTransformRef.current) return;
    lastTransformRef.current = next;
    el.style.transform = next;
  }, []);

  const triggerJump = useCallback(() => {
    setJumping(true);
    spawnFx(posRef.current.x + WHALE_W / 2, posRef.current.y, 'heart', 1);
    spawnFx(posRef.current.x + WHALE_W / 2, posRef.current.y + 8, 'bubble', 2);
    window.setTimeout(() => setJumping(false), 720);
  }, [spawnFx]);

  useEffect(() => {
    if (!visible) return;
    reducedMotionRef.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const initial = getComposerPerchTarget(0.76, true);
    posRef.current = { ...initial };
    targetRef.current = { ...initial };
    applyTransform(initial.x, initial.y, 0);
  }, [visible, getComposerPerchTarget, applyTransform]);

  useEffect(() => {
    if (!visible) return;
    if (behavior === 'sit' || (isBusy && behavior === 'auto')) {
      modeRef.current = 'perch';
      setPerched(true);
      targetRef.current = getComposerPerchTarget(undefined, true);
      phaseTimerRef.current = 6;
    } else if (behavior === 'roam' || (isDownloading && behavior === 'auto')) {
      modeRef.current = 'swim';
      setPerched(false);
      targetRef.current = pickRandomSwimTarget();
      phaseTimerRef.current = 3.5;
    }
  }, [behavior, isBusy, isDownloading, visible, getComposerPerchTarget, pickRandomSwimTarget]);

  useEffect(() => {
    if (!visible) return;
    const updateComposer = () => {
      measureComposerRect();
      if (modeRef.current === 'perch') {
        const spot = getComposerPerchTarget();
        targetRef.current = spot;
        posRef.current = spot;
        applyTransform(spot.x, spot.y, 0);
      }
    };
    const ro =
      typeof ResizeObserver !== 'undefined' && composerRef.current
        ? new ResizeObserver(updateComposer)
        : null;
    if (ro && composerRef.current) ro.observe(composerRef.current);
    window.addEventListener('resize', updateComposer);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateComposer);
    };
  }, [visible, composerRef, measureComposerRect, getComposerPerchTarget, applyTransform]);

  useEffect(() => {
    if (!visible) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastStepTs = lastTs;

    const tick = (now: number) => {
      if (document.hidden) {
        lastTs = now;
        lastStepTs = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      // Throttle motion integration to ~24fps to minimize compositor overhead
      if (now - lastStepTs < 40) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastStepTs = now;

      const dt = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;
      bobPhaseRef.current += dt * (modeRef.current === 'swim' ? 3.2 : 1.8);

      if (!dragStartRef.current) {
        if (reducedMotionRef.current) {
          const spot = getComposerPerchTarget();
          posRef.current = spot;
          applyTransform(spot.x, spot.y, 0);
        } else {
          if (modeRef.current === 'perch') {
            targetRef.current = getComposerPerchTarget();
          }

          const dx = targetRef.current.x - posRef.current.x;
          const dy = targetRef.current.y - posRef.current.y;
          const dist = Math.hypot(dx, dy);

          const speed =
            modeRef.current === 'swim' ? (isDownloading ? 145 : 92) : dist > 16 ? 130 : 220;

          if (dist > 1.5) {
            const step = Math.min(dist, speed * dt);
            posRef.current.x += (dx / dist) * step;
            posRef.current.y += (dy / dist) * step;

            if (Math.abs(dx) > 6) {
              const nextFacing: 'right' | 'left' = dx > 0 ? 'right' : 'left';
              if (nextFacing !== facingRef.current) {
                facingRef.current = nextFacing;
                setFacing(nextFacing);
              }
            }
          }

          if (modeRef.current === 'swim' || dist > 1.5) {
            const bobAmp = modeRef.current === 'perch' ? 1.5 : 6;
            const bobY = Math.sin(bobPhaseRef.current) * bobAmp;
            const rawTilt =
              modeRef.current === 'swim' && dist > 10
                ? Math.max(-14, Math.min(14, (dy / Math.max(40, Math.abs(dx))) * 18))
                : 0;
            const tilt = facingRef.current === 'left' ? -rawTilt : rawTilt;
            applyTransform(posRef.current.x, posRef.current.y + bobY, tilt);
          } else {
            // Perched at rest: snap once and let lightweight CSS bob handle motion
            applyTransform(posRef.current.x, posRef.current.y, 0);
          }

          phaseTimerRef.current -= dt;
          if (behavior === 'auto' && !isBusy) {
            if (modeRef.current === 'perch' && phaseTimerRef.current <= 0 && !isDownloading) {
              if (Math.random() < 0.35) {
                perchRatioRef.current = 0.16 + Math.random() * 0.68;
                phaseTimerRef.current = 4 + Math.random() * 3;
              } else {
                modeRef.current = 'swim';
                setPerched(false);
                swimsLeftRef.current = 2 + Math.floor(Math.random() * 2);
                targetRef.current = pickRandomSwimTarget();
                phaseTimerRef.current = 6;
              }
            } else if (modeRef.current === 'swim' && (dist < 14 || phaseTimerRef.current <= 0)) {
              if (isDownloading || swimsLeftRef.current > 0) {
                swimsLeftRef.current = Math.max(0, swimsLeftRef.current - 1);
                targetRef.current = pickRandomSwimTarget();
                phaseTimerRef.current = 5.5;
              } else {
                modeRef.current = 'perch';
                setPerched(true);
                perchRatioRef.current = 0.18 + Math.random() * 0.64;
                targetRef.current = getComposerPerchTarget();
                phaseTimerRef.current = 6 + Math.random() * 4;
              }
            }
          } else if (behavior === 'roam' && (dist < 14 || phaseTimerRef.current <= 0)) {
            targetRef.current = pickRandomSwimTarget();
            phaseTimerRef.current = 5.5;
          } else if (behavior === 'sit' && phaseTimerRef.current <= 0) {
            perchRatioRef.current = 0.2 + Math.random() * 0.6;
            phaseTimerRef.current = 7;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    visible,
    behavior,
    isBusy,
    isDownloading,
    getComposerPerchTarget,
    pickRandomSwimTarget,
    applyTransform,
  ]);

  useEffect(() => {
    if (!visible || perched || dragging) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const tailX =
        facingRef.current === 'right' ? posRef.current.x + 6 : posRef.current.x + WHALE_W - 6;
      const tailY = posRef.current.y + WHALE_H * 0.55;
      spawnFx(tailX, tailY, 'bubble', 1);
    }, 2400);
    return () => window.clearInterval(id);
  }, [visible, perched, dragging, spawnFx]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: posRef.current.x,
      originY: posRef.current.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 5) {
      drag.moved = true;
      setDragging(true);
      setPerched(false);
    }
    if (drag.moved) {
      const nx = Math.max(8, Math.min(window.innerWidth - WHALE_W - 8, drag.originX + dx));
      const ny = Math.max(8, Math.min(window.innerHeight - WHALE_H - 8, drag.originY + dy));
      if (Math.abs(nx - posRef.current.x) > 1.5) {
        const nf: 'right' | 'left' = nx > posRef.current.x ? 'right' : 'left';
        facingRef.current = nf;
        setFacing(nf);
      }
      posRef.current = { x: nx, y: ny };
      targetRef.current = { x: nx, y: ny };
      applyTransform(nx, ny, 0);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStartRef.current = null;
    setDragging(false);

    if (!drag.moved) {
      triggerJump();
      return;
    }

    const el = composerRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      const whaleCenterX = posRef.current.x + WHALE_W / 2;
      const whaleBottomY = posRef.current.y + BELLY_OFFSET_Y;
      const withinX = whaleCenterX >= r.left - 16 && whaleCenterX <= r.right + 16;
      const nearTop = Math.abs(whaleBottomY - r.top) < 88;
      if (withinX && nearTop) {
        perchRatioRef.current = Math.min(0.88, Math.max(0.12, (whaleCenterX - r.left) / r.width));
        modeRef.current = 'perch';
        setPerched(true);
        targetRef.current = getComposerPerchTarget(perchRatioRef.current);
        phaseTimerRef.current = 8;
        spawnFx(whaleCenterX, r.top - 22, 'heart', 1);
        return;
      }
    }

    modeRef.current = 'swim';
    setPerched(false);
    phaseTimerRef.current = 4.5;
    swimsLeftRef.current = 2;
  };

  const handleDoubleClick = () => {
    if (modeRef.current === 'perch') {
      modeRef.current = 'swim';
      setPerched(false);
      targetRef.current = pickRandomSwimTarget();
      phaseTimerRef.current = 6;
      swimsLeftRef.current = 3;
      onChangeBehavior?.('auto');
      triggerJump();
    } else {
      modeRef.current = 'perch';
      setPerched(true);
      perchRatioRef.current = 0.72;
      targetRef.current = getComposerPerchTarget();
      phaseTimerRef.current = 9;
      triggerJump();
    }
  };

  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="false">
      {/* Ambient bubbles & tap hearts */}
      {fx.map((item) => (
        <span
          key={item.id}
          style={{ left: `${Math.round(item.x)}px`, top: `${Math.round(item.y)}px` }}
          className={`pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 ${
            item.kind === 'heart' ? 'animate-whale-heart' : 'animate-whale-bubble'
          }`}
          aria-hidden="true"
        >
          {item.kind === 'heart' ? (
            <svg width="18" height="16" viewBox="0 0 24 22">
              <path
                d="M12 20.4C12 20.4 2 13.8 2 6.8C2 3.5 4.6 1 7.8 1C9.8 1 11.4 2 12 3.4C12.6 2 14.2 1 16.2 1C19.4 1 22 3.5 22 6.8C22 13.8 12 20.4 12 20.4Z"
                fill="var(--md-primary)"
              />
            </svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 12 12">
              <circle
                cx="6"
                cy="6"
                r="4.5"
                fill="var(--md-primary-soft)"
                fillOpacity="0.45"
                stroke="var(--md-primary-soft)"
                strokeWidth="1.2"
              />
              <circle cx="4.5" cy="4.2" r="1.2" fill="#FFFFFF" opacity="0.85" />
            </svg>
          )}
        </span>
      ))}

      {/* The free-roaming & bar-perching Coral Dark Beluga */}
      <div
        ref={whaleBoxRef}
        role="button"
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerJump();
          }
        }}
        aria-label="Beluga companion — tap to jump, drag anywhere, double-click to sit on or leave the message bar"
        style={{
          width: WHALE_W,
          height: WHALE_H,
          transform: 'translate3d(320px, 500px, 0)',
          touchAction: 'none',
        }}
        className={`group pointer-events-auto fixed left-0 top-0 select-none will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)] rounded-full ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Subtle whisper hint only on hover */}
        <span
          className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full apple-glass px-2.5 py-0.5 text-[10px] font-medium text-[var(--md-on-surface-var)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          aria-hidden="true"
        >
          {perched ? 'Double-click to swim' : 'Double-click to sit'}
        </span>

        <div className={jumping ? 'animate-whale-breach' : perched ? 'animate-whale-bob' : ''}>
          <PixelWhale
            size={WHALE_W}
            facing={facing}
            happy={jumping || dragging || isBusy}
            showSpout
          />
        </div>
      </div>
    </div>
  );
});
