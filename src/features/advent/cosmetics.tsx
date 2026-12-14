import { useContext, useId } from "react";
import { cn } from "@/lib/utils";
import { ViewerIdContext } from "@/lib/viewer";
import { SnowField } from "./snow";
import { useRewards } from "./advent-store";

export const BADGE_DAY = 7;
export const FRAME_DAY = 14;
export const SNOW_DAY = 1;

type Received = { year: number; day: number };

export type Cosmetics = {
  badgeYears: number[];
  frame: boolean;
  snow: boolean;
};

const none: Cosmetics = { badgeYears: [], frame: false, snow: false };

export function cosmeticsOf(received: readonly Received[]): Cosmetics {
  if (received.length === 0) return none;
  return {
    badgeYears: received.filter((item) => item.day === BADGE_DAY).map((item) => item.year),
    frame: received.some((item) => item.day === FRAME_DAY),
    snow: received.some((item) => item.day === SNOW_DAY),
  };
}

export function useCosmetics(userId: string | null | undefined, fromServer: readonly Received[] = []): Cosmetics {
  const viewerId = useContext(ViewerIdContext);
  const rewards = useRewards();
  if (userId && userId === viewerId && rewards) return cosmeticsOf(rewards.filter((reward) => reward.enabled));
  return cosmeticsOf(fromServer);
}

const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x + r * 0.14} ${y - r * 0.14} ${x + r} ${y}Q${x + r * 0.14} ${y + r * 0.14} ${x} ${y + r}Q${x - r * 0.14} ${y + r * 0.14} ${x - r} ${y}Q${x - r * 0.14} ${y - r * 0.14} ${x} ${y - r}Z`;

const flakeArm = "M32 27.4V48.6M28.8 30.2L32 33.4L35.2 30.2M28.8 45.8L32 42.6L35.2 45.8";

export function ChristmasBadgeArt({ className }: { className?: string }) {
  const id = useId();
  const body = `${id}-body`;
  const inner = `${id}-inner`;
  const gold = `${id}-gold`;
  const ring = `${id}-ring`;
  const red = `${id}-red`;
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("shrink-0 overflow-visible", className)}>
      <defs>
        <radialGradient id={body} cx="0.3" cy="0.22" r="1.05">
          <stop offset="0" stopColor="#7cf2a8" />
          <stop offset="0.5" stopColor="#25b360" />
          <stop offset="1" stopColor="#0a5a31" />
        </radialGradient>
        <linearGradient id={inner} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#1f9d54" />
          <stop offset="1" stopColor="#0f6e3a" />
        </linearGradient>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2bd" />
          <stop offset="0.5" stopColor="#f0b93a" />
          <stop offset="1" stopColor="#a8700c" />
        </linearGradient>
        <linearGradient id={ring} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe48a" />
          <stop offset="1" stopColor="#d49a1c" />
        </linearGradient>
        <linearGradient id={red} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff6f78" />
          <stop offset="1" stopColor="#c3203a" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="38" r="22.5" fill={`url(#${body})`} stroke="#052e1a" strokeWidth="2.8" />
      <path d="M32 60.5A22.5 22.5 0 0 0 54.5 38A22.5 22.5 0 0 1 48 53.9Z" fill="#031f10" opacity="0.32" />
      <path d="M12.6 30.2A22.5 22.5 0 0 1 28 16.2" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity="0.5" />
      <circle cx="32" cy="38" r="17" fill={`url(#${inner})`} stroke={`url(#${ring})`} strokeWidth="1.8" />
      <path d="M17.6 33.4A15.6 15.6 0 0 1 30 22.6" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity="0.28" />
      <g fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d={flakeArm} />
        <path d={flakeArm} transform="rotate(60 32 38)" />
        <path d={flakeArm} transform="rotate(120 32 38)" />
      </g>
      <circle cx="32" cy="38" r="2.1" fill={`url(#${gold})`} stroke="#6b4607" strokeWidth="0.9" />
      <rect x="24.6" y="10.6" width="14.8" height="8.4" rx="2.4" fill={`url(#${gold})`} stroke="#6b4300" strokeWidth="1.6" />
      <path d="M28.6 11.8V18M32 11.8V18M35.4 11.8V18" stroke="#8a5a06" strokeWidth="0.9" opacity="0.55" />
      <path d="M25.8 12.6H38.2" stroke="#fff" strokeWidth="1" strokeLinecap="round" opacity="0.7" />
      <path d="M30.6 9.4C27.2 12.6 24 12.4 22.2 10.8C20.6 9.2 21.6 5.8 24.6 5C27 4.4 29.6 6 31.4 8.4Z" fill={`url(#${red})`} stroke="#7a1426" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M33.4 9.4C36.8 12.6 40 12.4 41.8 10.8C43.4 9.2 42.4 5.8 39.4 5C37 4.4 34.4 6 32.6 8.4Z" fill={`url(#${red})`} stroke="#7a1426" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M24.6 7.4C26 6.6 27.6 7.2 28.8 8.6M39.4 7.4C38 6.6 36.4 7.2 35.2 8.6" fill="none" stroke="#fff" strokeWidth="1" strokeLinecap="round" opacity="0.5" />
      <circle cx="32" cy="8.8" r="2.7" fill="#e23a46" stroke="#7a1426" strokeWidth="1.3" />
      <g fill="#fff3c4" stroke="#b9801a" strokeWidth="0.8" strokeLinejoin="round">
        <path className="advent-twinkle" d={star(9.5, 16, 5.6)} />
        <path className="advent-twinkle [animation-delay:.5s]" d={star(55.5, 25, 4.4)} />
        <path className="advent-twinkle [animation-delay:1s]" d={star(52.5, 55, 3.4)} />
        <path className="advent-twinkle [animation-delay:.3s]" d={star(11.5, 52, 2.8)} />
      </g>
    </svg>
  );
}

const FRAME = { width: 1810, height: 637, left: 178, right: 1632, top: 102 };
type FrameFit = "outside" | "edge";
const fitInset: Record<FrameFit, number> = { outside: 0, edge: 0.5 };

function frameGeometry(fit: FrameFit) {
  const out = 1 - fitInset[fit];
  const side = FRAME.left * out;
  const top = FRAME.top * out;
  const banner = FRAME.right - FRAME.left + 2 * FRAME.left * fitInset[fit];
  return { side, top, banner };
}

export const FRAME_SPACE = { side: "10%", top: "6%" };

export function frameOverhang(fit: FrameFit = "edge") {
  const { top, banner } = frameGeometry(fit);
  return `${(top / banner) * 100}%`;
}

export function frameRoom(fit: FrameFit = "edge") {
  const { side, top, banner } = frameGeometry(fit);
  const outer = banner + 2 * side;
  return { marginInline: `${(side / outer) * 100}%`, marginTop: `${(top / outer) * 100}%` };
}

export function BannerFrame({ className, fit = "edge" }: { className?: string; fit?: FrameFit }) {
  const { side, top, banner } = frameGeometry(fit);
  return (
    <img
      src="/christmas-frame.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn("sticker-lift pointer-events-none absolute z-[5] h-auto max-w-none select-none", className)}
      style={{
        left: `${(-side / banner) * 100}%`,
        top: 0,
        width: `${(FRAME.width / banner) * 100}%`,
        transform: `translateY(${(-top / FRAME.height) * 100}%)`,
      }}
    />
  );
}

export function ProfileSnow({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 z-[6] overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)]",
        className,
      )}
    >
      <SnowField tone="any" density={1.2} detail={0.8} />
    </div>
  );
}
