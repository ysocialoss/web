import moderator from "@/assets/badges/moderator.svg";
import developer from "@/assets/badges/developer.svg";
import og from "@/assets/badges/og.svg";
import bugHunter from "@/assets/badges/bug-hunter.svg";
import communityContributor from "@/assets/badges/community-contributor.svg";
import eventWinner from "@/assets/badges/event-winner.svg";
import contributorCount from "@/assets/badges/contributor-count.svg";
import type { ProfileBadge } from "@/lib/api";

export const badgeArt: Partial<Record<ProfileBadge["key"], string>> = {
  moderator,
  developer,
  og,
  "bug-hunter": bugHunter,
  "community-contributor": communityContributor,
  "event-winner": eventWinner,
};

export const contributorCountArt = contributorCount;
