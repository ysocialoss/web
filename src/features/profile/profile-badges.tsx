import { useState, type ReactNode } from "react";
import {
  Bug,
  Gem,
  GitPullRequest,
  HeartHandshake,
  ShieldCheck,
  Terminal,
  Trophy,
  type LucideIcon,
} from "lucide-react";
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

const icons: Partial<Record<ProfileBadge["key"], LucideIcon>> = {
  moderator: ShieldCheck,
  developer: Terminal,
  og: Gem,
  "bug-hunter": Bug,
  "community-contributor": HeartHandshake,
  "event-winner": Trophy,
};

type BadgeArt =
  | { kind: "icon"; key: ProfileBadge["key"]; icon: string }
  | { kind: "christmas" }
  | { kind: "count"; count: string };

export type DisplayBadge = {
  id: string;
  label: string;
  description: string;
  tone: ProfileBadge["tone"];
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
      tone: badge.tone,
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
            tone: "teal",
            rare: true,
            art: { kind: "count", count },
          },
        ]
      : [];
  const christmas = christmasYears.map(
    (year): DisplayBadge => ({
      id: `christmas-${year}`,
      label: `Christmas ${year}`,
      description: "",
      tone: "green",
      rare: false,
      art: { kind: "christmas" },
    }),
  );
  return [
    ...assigned.filter((badge) => badge.rare),
    ...contributor,
    ...assigned.filter((badge) => !badge.rare),
    ...christmas,
  ];
}

function BadgeArtwork({ art, compact }: { art: BadgeArt; compact: boolean }) {
  if (art.kind === "christmas")
    return <ChristmasBadgeArt className="size-[1.1rem]" />;
  if (art.kind === "count")
    return (
      <>
        <GitPullRequest className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
        {!compact && art.count}
      </>
    );
  const Icon = icons[art.key];
  if (Icon) return <Icon className="size-3.5" strokeWidth={2.25} aria-hidden="true" />;
  return (
    <span
      aria-hidden="true"
      className="block size-3.5 bg-current mask-contain mask-center mask-no-repeat"
      style={{ maskImage: `url("/api/profiles/badge-icons/${art.icon}")` }}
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
      data-badge-tone={badge.tone}
      data-rare={badge.rare || undefined}
      className={cn(
        "badge-face inline-flex h-6 min-w-6 shrink-0 items-center justify-center gap-1 rounded-[30%] [corner-shape:squircle]",
        badge.art.kind === "count" && !compact && "px-1.5 text-xs font-semibold tabular-nums",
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
        className="relative shrink-0 cursor-default rounded-[30%] outline-none [corner-shape:squircle] after:absolute after:-inset-1 after:content-[''] focus-visible:ring-2 focus-visible:ring-ring"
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
  "relative inline-flex h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-[30%] bg-foreground/8 px-1.5 text-xs font-semibold text-muted-foreground tabular-nums outline-none [corner-shape:squircle] after:absolute after:-inset-1 after:content-[''] hover:bg-foreground/14 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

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
        "inline-flex flex-wrap items-center gap-1 rounded-[0.8rem] bg-muted/60 p-[3px] ring-1 ring-inset ring-foreground/10 [corner-shape:squircle]",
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
