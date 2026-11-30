import { useState, type ReactNode } from "react";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ChristmasBadgeArt } from "@/features/advent/cosmetics";
import type { ProfileBadge } from "@/lib/api";
import { cn } from "@/lib/utils";
import { badgeArt, contributorCountArt } from "./badge-art";

type BadgeArt =
  | { kind: "icon"; key: ProfileBadge["key"]; icon: string | null }
  | { kind: "christmas" }
  | { kind: "count"; count: string };

export type DisplayBadge = {
  id: string;
  label: string;
  description: string;
  rare: boolean;
  art: BadgeArt;
};

export function buildDisplayBadges(
  badges: readonly ProfileBadge[],
  christmasYears: readonly number[] = [],
  contributions = 0,
): DisplayBadge[] {
  const assigned = badges.map(
    (badge): DisplayBadge => ({
      id: badge.id,
      label: badge.label,
      description: badge.tooltip,
      rare: badge.rare,
      art: { kind: "icon", key: badge.key, icon: badge.icon },
    }),
  );
  const count = contributions.toLocaleString();
  const contributor: DisplayBadge[] =
    contributions > 0
      ? [
          {
            id: "contributor",
            label: `Contributor · ${count}`,
            description: `${count} public ysocialoss ${contributions === 1 ? "contribution" : "contributions"}`,
            rare: true,
            art: { kind: "count", count },
          },
        ]
      : [];
  const years = [...christmasYears].sort((a, b) => a - b);
  const christmas: DisplayBadge[] =
    years.length > 0
      ? [
          {
            id: "christmas",
            label: `Christmas ${years.join(", ")}`,
            description: "",
            rare: false,
            art: { kind: "christmas" },
          },
        ]
      : [];
  return [
    ...assigned.filter((badge) => badge.rare),
    ...contributor,
    ...assigned.filter((badge) => !badge.rare),
    ...christmas,
  ];
}

function BadgeArtwork({ art, compact }: { art: BadgeArt; compact: boolean }) {
  if (art.kind === "christmas")
    return <ChristmasBadgeArt className="size-5" />;
  if (art.kind === "count")
    return (
      <>
        <img src={contributorCountArt} alt="" decoding="sync" draggable={false} className="size-5" />
        {!compact && art.count}
      </>
    );
  const src = badgeArt[art.key];
  if (src)
    return <img src={src} alt="" decoding="sync" draggable={false} className="size-5" />;
  return (
    <span
      aria-hidden="true"
      className="block size-4 bg-current opacity-70 mask-contain mask-center mask-no-repeat"
      style={art.icon ? { maskImage: `url("/api/profiles/badge-icons/${art.icon}")` } : undefined}
    />
  );
}

export function BadgeFace({
  badge,
  className,
  compact = false,
}: {
  badge: DisplayBadge;
  className?: string;
  compact?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-6 min-w-6 shrink-0 items-center justify-center gap-0.5",
        badge.art.kind === "count" && !compact && "pe-1 text-xs font-semibold tabular-nums text-foreground",
        className,
      )}
    >
      <BadgeArtwork art={badge.art} compact={compact} />
    </span>
  );
}

function BadgeTile({ badge }: { badge: DisplayBadge }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        type="button"
        aria-label={badge.label}
        closeOnClick={false}
        onClick={() => setOpen((current) => !current)}
        className="relative inline-flex shrink-0 cursor-default rounded-lg outline-none transition-transform after:absolute after:-inset-1 after:content-[''] focus-visible:ring-2 focus-visible:ring-ring motion-safe:hover:scale-110"
      >
        <BadgeFace badge={badge} />
      </TooltipTrigger>
      <TooltipContent
        role="tooltip"
        className="flex-col items-start gap-0.5 px-3 py-2"
      >
        <span className="font-semibold">{badge.label}</span>
        {badge.description && (
          <span className="opacity-80">{badge.description}</span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

const moreClassName =
  "relative inline-flex h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg px-1.5 text-xs font-semibold text-muted-foreground tabular-nums outline-none [corner-shape:squircle] after:absolute after:-inset-1 after:content-[''] hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

function BadgeList({ badges }: { badges: DisplayBadge[] }): ReactNode {
  return (
    <ul className="flex flex-col gap-2.5">
      {badges.map((badge) => (
        <li key={badge.id} className="flex items-center gap-3">
          <BadgeFace badge={badge} compact />
          <div className="min-w-0">
            <p className="text-sm leading-tight font-semibold">{badge.label}</p>
            {badge.description && (
              <p className="text-xs text-muted-foreground">{badge.description}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BadgeTray({
  badges,
  max = 5,
  overflow = "popover",
  className,
}: {
  badges: DisplayBadge[];
  max?: number;
  overflow?: "popover" | "inline";
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  if (badges.length === 0) return null;
  const fits = badges.length <= max + 1 || (overflow === "inline" && expanded);
  const shown = fits ? badges : badges.slice(0, max);
  const hidden = badges.length - shown.length;
  return (
    <div
      role="group"
      aria-label="Badges"
      className={cn(
        "inline-flex flex-wrap items-center gap-0.5 rounded-[0.8rem] bg-muted/60 p-[3px] ring-1 ring-inset ring-foreground/10 [corner-shape:squircle]",
        className,
      )}
    >
      {shown.map((badge) => (
        <BadgeTile key={badge.id} badge={badge} />
      ))}
      {hidden > 0 &&
        (overflow === "inline" ? (
          <button
            type="button"
            aria-label={`Show ${hidden} more ${hidden === 1 ? "badge" : "badges"}`}
            className={moreClassName}
            onClick={() => setExpanded(true)}
          >
            +{hidden}
          </button>
        ) : (
          <Popover>
            <PopoverTrigger
              aria-label={`Show all ${badges.length} badges`}
              className={moreClassName}
            >
              +{hidden}
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72">
              <PopoverHeader>
                <PopoverTitle>Badges</PopoverTitle>
              </PopoverHeader>
              <BadgeList badges={badges} />
            </PopoverContent>
          </Popover>
        ))}
    </div>
  );
}
