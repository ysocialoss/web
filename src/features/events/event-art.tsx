import { useEffect, useId, useState, type ReactNode } from "react";
import { useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";

function Trophy() {
  const id = useId();
  return (
    <svg viewBox="0 0 120 120" className="size-full" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE9A3" />
          <stop offset="0.55" stopColor="#FFC83D" />
          <stop offset="1" stopColor="#F08A0C" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFB02E" />
          <stop offset="1" stopColor="#D9730D" />
        </linearGradient>
        <radialGradient id={`${id}p`} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#F9A8D4" />
          <stop offset="1" stopColor="#C026D3" />
        </radialGradient>
      </defs>
      <path d="M30 28c-14 0-20 8-18 18 2 10 12 18 26 20" fill="none" stroke={`url(#${id}b)`} strokeWidth="7" strokeLinecap="round" />
      <path d="M90 28c14 0 20 8 18 18-2 10-12 18-26 20" fill="none" stroke={`url(#${id}b)`} strokeWidth="7" strokeLinecap="round" />
      <path d="M28 14h64c0 30-4 52-32 58C32 66 28 44 28 14Z" fill={`url(#${id}g)`} />
      <path d="M38 20c-1 22 3 38 14 46" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="5" strokeLinecap="round" />
      <rect x="54" y="70" width="12" height="18" rx="3" fill={`url(#${id}b)`} />
      <ellipse cx="60" cy="102" rx="30" ry="10" fill="#D9730D" />
      <ellipse cx="60" cy="98" rx="30" ry="10" fill={`url(#${id}g)`} />
      <circle cx="46" cy="36" r="6" fill={`url(#${id}p)`} />
      <circle cx="60" cy="42" r="6" fill={`url(#${id}p)`} />
      <circle cx="74" cy="36" r="6" fill={`url(#${id}p)`} />
    </svg>
  );
}

function Coin() {
  const id = useId();
  return (
    <svg viewBox="0 0 120 120" className="size-full" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F5D0FE" />
          <stop offset="1" stopColor="#A21CAF" />
        </linearGradient>
        <radialGradient id={`${id}f`} cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#EDE9FE" />
          <stop offset="1" stopColor="#8B5CF6" />
        </radialGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FDA4AF" />
          <stop offset="1" stopColor="#E11D48" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="52" fill={`url(#${id}r)`} />
      <circle cx="60" cy="60" r="43" fill={`url(#${id}f)`} />
      <path d="M60 86C34 68 32 52 40 44c7-7 16-3 20 4 4-7 13-11 20-4 8 8 6 24-20 42Z" fill={`url(#${id}h)`} />
      <path d="M36 40c6-14 22-18 34-12" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

function Star() {
  const id = useId();
  return (
    <svg viewBox="0 0 120 120" className="size-full" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FEF3A6" />
          <stop offset="0.6" stopColor="#FBBF24" />
          <stop offset="1" stopColor="#F97316" />
        </linearGradient>
      </defs>
      <path
        d="M60 8l14.4 32.6 35.4 3.4-26.6 23.4 7.8 34.8L60 84.6 33 102.2l7.8-34.8L14.2 44l35.4-3.4L60 8Z"
        fill={`url(#${id}s)`}
        stroke="#FBBF24"
        strokeWidth="8"
        strokeLinejoin="round"
      />
      <path d="M44 38l8-18" fill="none" stroke="#fff" strokeOpacity="0.65" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

function Heart() {
  const id = useId();
  return (
    <svg viewBox="0 0 120 120" className="size-full" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FDA4AF" />
          <stop offset="0.6" stopColor="#FB4F7A" />
          <stop offset="1" stopColor="#BE123C" />
        </linearGradient>
      </defs>
      <path d="M60 104C16 74 8 46 24 28c13-14 30-8 36 6 6-14 23-20 36-6 16 18 8 46-36 76Z" fill={`url(#${id}h)`} />
      <path d="M26 44c2-10 10-16 20-14" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

function Sparkle({ tone }: { tone: "cyan" | "pink" | "lime" }) {
  const id = useId();
  const [from, to] = { cyan: ["#CFFAFE", "#22A7F0"], pink: ["#FBCFE8", "#EC4899"], lime: ["#ECFCCB", "#84CC16"] }[tone];
  return (
    <svg viewBox="0 0 120 120" className="size-full" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      <path d="M60 6C64 40 80 56 114 60 80 64 64 80 60 114 56 80 40 64 6 60 40 56 56 40 60 6Z" fill={`url(#${id}s)`} />
    </svg>
  );
}

function Gift() {
  const id = useId();
  return (
    <svg viewBox="0 0 120 120" className="size-full" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A5F3FC" />
          <stop offset="1" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FDE68A" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <rect x="16" y="46" width="88" height="62" rx="10" fill={`url(#${id}b)`} />
      <rect x="10" y="32" width="100" height="24" rx="9" fill={`url(#${id}b)`} />
      <rect x="53" y="32" width="14" height="76" fill={`url(#${id}r)`} />
      <path d="M60 32C40 32 30 14 42 10c12-4 18 12 18 22Z" fill={`url(#${id}r)`} />
      <path d="M60 32c20 0 30-18 18-22-12-4-18 12-18 22Z" fill={`url(#${id}r)`} />
      <path d="M24 58v36" stroke="#fff" strokeOpacity="0.5" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export type ArtKind = "trophy" | "coin" | "star" | "heart" | "gift" | "sparkle-cyan" | "sparkle-pink" | "sparkle-lime";

export function EventSticker({ kind }: { kind: ArtKind }): ReactNode {
  return <span className="sticker-lift block size-full"><StickerArt kind={kind} /></span>;
}

function StickerArt({ kind }: { kind: ArtKind }): ReactNode {
  if (kind === "trophy") return <Trophy />;
  if (kind === "coin") return <Coin />;
  if (kind === "star") return <Star />;
  if (kind === "heart") return <Heart />;
  if (kind === "gift") return <Gift />;
  return <Sparkle tone={kind === "sparkle-pink" ? "pink" : kind === "sparkle-lime" ? "lime" : "cyan"} />;
}

const burstColors = ["#FFC83D", "#F472B6", "#38BDF8", "#A78BFA", "#84CC16", "#FB7185"];

function Burst({ id }: { id: number }) {
  return (
    <>
      {burstColors.map((color, index) => {
        const angle = (index / burstColors.length) * Math.PI * 2 + id;
        return (
          <m.span
            key={`${id}-${color}`}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 size-2.5 rounded-full"
            style={{ backgroundColor: color }}
            initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
            animate={{ x: Math.cos(angle) * 64, y: Math.sin(angle) * 64, scale: 0.2, opacity: 0 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
          />
        );
      })}
    </>
  );
}

function Sticker({
  kind,
  className,
  depth,
  tilt,
  float,
  mx,
  my,
  reduced,
}: {
  kind: ArtKind;
  className: string;
  depth: number;
  tilt: number;
  float: number;
  mx: MotionValue<number>;
  my: MotionValue<number>;
  reduced: boolean;
}) {
  const x = useTransform(mx, [-1, 1], [-depth, depth]);
  const y = useTransform(my, [-1, 1], [-depth, depth]);
  const [pops, setPops] = useState(0);
  useEffect(() => {
    if (!pops) return;
    const timer = window.setTimeout(() => setPops(0), 800);
    return () => window.clearTimeout(timer);
  }, [pops]);
  return (
    <m.div style={reduced ? undefined : { x, y }} className={cn("absolute", className)}>
      <div className="event-art-float size-full" style={{ animationDuration: `${float}s` }}>
        <m.div
          role="presentation"
          className="relative size-full cursor-pointer select-none"
          initial={{ rotate: tilt }}
          animate={{ rotate: tilt, scale: 1 }}
          whileHover={reduced ? undefined : { scale: 1.14, rotate: tilt - 8 }}
          whileTap={reduced ? undefined : { scale: 0.82, rotate: tilt + 40 }}
          onTap={() => setPops((count) => count + 1)}
        >
          <EventSticker kind={kind} />
          {pops > 0 && <Burst key={pops} id={pops} />}
        </m.div>
      </div>
    </m.div>
  );
}

const layout: { kind: ArtKind; className: string; depth: number; tilt: number; float: number }[] = [
  { kind: "trophy", className: "top-0 left-1 size-20 sm:top-2 sm:left-0 sm:size-36 lg:left-6 lg:size-44", depth: 18, tilt: -12, float: 5 },
  { kind: "coin", className: "top-2 right-1 size-16 sm:top-8 sm:right-0 sm:size-32 lg:right-8 lg:size-40", depth: 26, tilt: 14, float: 6 },
  { kind: "heart", className: "bottom-4 left-1 hidden size-14 sm:block sm:size-24 lg:left-12 lg:size-28", depth: 22, tilt: -8, float: 4.5 },
  { kind: "star", className: "right-1 bottom-6 hidden size-16 sm:block sm:size-24 lg:right-14 lg:size-32", depth: 30, tilt: 10, float: 5.5 },
  { kind: "sparkle-cyan", className: "top-[44%] left-[4%] hidden size-8 sm:block lg:size-10", depth: 38, tilt: 0, float: 3.5 },
  { kind: "sparkle-pink", className: "top-[18%] right-[22%] hidden size-7 sm:block lg:size-9", depth: 34, tilt: 0, float: 4 },
  { kind: "sparkle-lime", className: "bottom-[30%] right-[3%] hidden size-8 sm:block", depth: 40, tilt: 0, float: 3.8 },
  { kind: "gift", className: "bottom-0 left-[22%] hidden size-16 lg:block", depth: 24, tilt: 8, float: 6 },
];

const cornerLayout: { kind: ArtKind; className: string; depth: number; tilt: number; float: number }[] = [
  { kind: "trophy", className: "top-28 left-3 size-12 lg:top-24 lg:left-8 lg:size-16", depth: 10, tilt: -12, float: 5 },
  { kind: "sparkle-cyan", className: "top-36 left-14 hidden size-5 lg:block", depth: 20, tilt: 0, float: 3.5 },
  { kind: "heart", className: "top-44 left-5 hidden size-10 lg:block lg:size-12", depth: 14, tilt: -8, float: 4.5 },
  { kind: "coin", className: "top-28 right-3 size-12 lg:top-24 lg:right-8 lg:size-16", depth: 12, tilt: 14, float: 6 },
  { kind: "sparkle-pink", className: "top-36 right-14 hidden size-5 lg:block", depth: 20, tilt: 0, float: 4 },
  { kind: "star", className: "top-44 right-5 hidden size-10 lg:block lg:size-12", depth: 16, tilt: -10, float: 5 },
  { kind: "gift", className: "bottom-24 left-3 size-11 md:bottom-8 lg:left-8 lg:size-14", depth: 12, tilt: 8, float: 6 },
  { kind: "sparkle-lime", className: "bottom-12 left-16 hidden size-5 lg:block", depth: 22, tilt: 0, float: 3.8 },
  { kind: "star", className: "bottom-32 left-5 hidden size-9 lg:block lg:size-11", depth: 16, tilt: 10, float: 5.5 },
  { kind: "heart", className: "bottom-24 right-3 size-11 md:bottom-8 lg:right-8 lg:size-14", depth: 14, tilt: 12, float: 4.2 },
  { kind: "sparkle-cyan", className: "bottom-12 right-16 hidden size-5 lg:block", depth: 22, tilt: 0, float: 3.6 },
  { kind: "trophy", className: "bottom-32 right-5 hidden size-9 lg:block lg:size-11", depth: 10, tilt: 8, float: 5.8 },
];

export function EventArt({ className, variant = "hero" }: { className?: string; variant?: "hero" | "corners" }) {
  const reduced = useReducedMotion() ?? false;
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const mx = useSpring(px, { stiffness: 90, damping: 18 });
  const my = useSpring(py, { stiffness: 90, damping: 18 });
  useEffect(() => {
    if (reduced) return;
    const move = (event: PointerEvent) => {
      px.set((event.clientX / window.innerWidth - 0.5) * 2);
      py.set((event.clientY / window.innerHeight - 0.5) * 2);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [reduced, px, py]);
  const items = variant === "corners" ? cornerLayout : layout;
  return (
    <div aria-hidden="true" className={cn("pointer-events-none inset-0", variant === "hero" && "absolute", className)}>
      {items.map((item, index) => (
        <Sticker
          key={`${item.kind}-${index}`}
          {...item}
          mx={mx}
          my={my}
          reduced={reduced}
          className={cn("pointer-events-auto", variant === "corners" && "opacity-60 transition-opacity duration-300 hover:opacity-100", item.className)}
        />
      ))}
    </div>
  );
}
