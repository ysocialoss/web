import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DisplayName } from "@/components/display-name";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BannerImage } from "@/features/profile/banner-image";
import {
  BadgeTray,
  buildDisplayBadges,
} from "@/features/profile/profile-badges";
import { api, gifMediaUrl } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  BADGE_DAY,
  BannerFrame,
  FRAME_DAY,
  FRAME_SPACE,
  ProfileSnow,
} from "./cosmetics";
import type { Session } from "@/lib/shared-types";

export type Viewer = Extract<
  Session,
  { authenticated: true; needsOnboarding: false }
>["user"];

export function PreviewBanner({
  viewer,
  className,
}: {
  viewer: Pick<Viewer, "bannerUrl" | "bannerCrop">;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-linear-to-br from-sky-200/70 via-emerald-100/60 to-rose-100/60 dark:from-sky-900/50 dark:via-emerald-900/35 dark:to-rose-900/35",
        className,
      )}
    >
      {viewer.bannerUrl && (
        <BannerImage src={viewer.bannerUrl} crop={viewer.bannerCrop} alt="" />
      )}
    </div>
  );
}

type PreviewProfile = Awaited<ReturnType<typeof api.profile>>["profile"];

const PROFILE_WIDTH = 360;

function BadgePreview({ viewer, year }: { viewer: Viewer; year: number }) {
  const [profile, setProfile] = useState<PreviewProfile | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    api
      .profile(viewer.handle, controller.signal)
      .then((result) => setProfile(result.profile))
      .catch(() => {});
    return () => controller.abort();
  }, [viewer.handle]);
  useLayoutEffect(() => {
    const root = page.current;
    const stage = tilt.current;
    const badge = root?.querySelector<HTMLElement>('[aria-label^="Christmas"]');
    if (!root || !stage || !badge) return;
    stage.style.transform = "none";
    root.style.transform = "none";
    const at = root.getBoundingClientRect();
    const target = badge.getBoundingClientRect();
    const x = target.left + target.width / 2 - at.left;
    const y = target.top + target.height / 2 - at.top;
    root.style.transform = `translate(calc(${-x}px / var(--zoom)), calc(${-y}px / var(--zoom)))`;
    stage.style.transform = "rotateX(16deg) rotateY(-24deg)";
    root.style.opacity = "1";
  }, [profile]);
  const badges = profile
    ? buildDisplayBadges(
        profile.badges,
        [year],
        profile.github?.contributionCount ?? 0,
      )
    : [];
  const avatarUrl = profile?.avatarUrl ?? null;
  return (
    <div className="relative h-72 w-full overflow-hidden rounded-3xl bg-background ring-1 ring-foreground/10 sm:h-80">
      <div className="absolute inset-0 [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,black_16%,black_84%,transparent),linear-gradient(to_bottom,transparent,black_20%,black_80%,transparent)] [perspective:640px]">
        {profile && (
          <div
            ref={tilt}
            className="absolute inset-0 [transform-style:preserve-3d]"
            style={{ transformOrigin: "52% 55%" }}
          >
            <div
              ref={page}
              aria-hidden="true"
              inert
              className="absolute top-[55%] left-[52%] text-left [--zoom:1.7] [zoom:var(--zoom)] [transform-style:preserve-3d] sm:[--zoom:2.4]"
              style={{
                width: PROFILE_WIDTH,
                transformOrigin: "0 0",
                opacity: 0,
              }}
            >
              <div className="relative mb-12 aspect-3/1 rounded-xl bg-linear-to-br from-muted to-muted/40">
                {profile.bannerUrl && (
                  <BannerImage
                    src={gifMediaUrl(profile.bannerUrl)}
                    crop={profile.bannerCrop}
                    alt=""
                  />
                )}
                <Avatar
                  hat
                  className="absolute -bottom-8 left-4 z-10 size-16 ring-4 ring-background"
                >
                  {avatarUrl && (
                    <AvatarImage
                      src={avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <AvatarFallback className="text-lg">
                    {profile.displayName.slice(0, 2)}
                  </AvatarFallback>
                </Avatar>
              </div>
              <h1 className="min-w-0 text-xl font-semibold wrap-anywhere">
                <DisplayName user={profile} />
              </h1>
              <p className="text-sm text-muted-foreground">@{profile.handle}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                {profile.pronouns && (
                  <p className="text-sm text-muted-foreground">
                    <bdi>{profile.pronouns}</bdi>
                  </p>
                )}
                <div
                  className="relative [transform-style:preserve-3d]"
                  style={{ transform: "translateZ(34px)" }}
                >
                  <span
                    aria-hidden="true"
                    className="absolute -inset-5 rounded-full bg-[radial-gradient(circle,rgb(246_205_110/0.38),transparent_66%)]"
                  />
                  <BadgeTray
                    badges={badges}
                    className="relative shadow-[0_10px_24px_rgb(0_0_0/0.45)]"
                  />
                </div>
              </div>
              <div className="mt-3 flex gap-x-4 text-sm text-muted-foreground">
                <span>
                  <strong className="font-semibold text-foreground">
                    {profile.followerCount.toLocaleString()}
                  </strong>{" "}
                  followers
                </span>
                <span>
                  <strong className="font-semibold text-foreground">
                    {profile.followingCount.toLocaleString()}
                  </strong>{" "}
                  following
                </span>
              </div>
              {profile.bio && (
                <p className="mt-3 text-sm whitespace-pre-wrap wrap-anywhere">
                  {profile.bio}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_46px_rgb(0_0_0/0.5)]"
      />
    </div>
  );
}

function FramePreview({ viewer }: { viewer: Viewer }) {
  return (
    <div
      className="w-full"
      style={{ paddingInline: FRAME_SPACE.side, paddingTop: FRAME_SPACE.top }}
    >
      <div className="relative aspect-3/1 w-full rounded-xl">
        <PreviewBanner
          viewer={viewer}
          className="absolute inset-0 rounded-xl"
        />
        <BannerFrame fit="outside" />
      </div>
    </div>
  );
}

function SnowPreview({ viewer }: { viewer: Viewer }) {
  const name = viewer.displayName.trim() || viewer.handle;
  return (
    <div className="relative w-full overflow-hidden rounded-3xl bg-card text-left ring-1 ring-foreground/10">
      <PreviewBanner viewer={viewer} className="aspect-3/1" />
      <div className="relative flex items-end gap-3 px-4 pb-4">
        <Avatar
          userId={viewer.id}
          className="-mt-8 size-16 shrink-0 ring-4 ring-card"
        >
          {viewer.avatarUrl && (
            <AvatarImage
              src={viewer.avatarUrl}
              alt=""
              referrerPolicy="no-referrer"
            />
          )}
          <AvatarFallback className="text-lg">
            {name.slice(0, 2)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 pt-2">
          <p className="truncate text-lg font-semibold">
            <DisplayName user={viewer} />
          </p>
          <p className="truncate text-sm text-muted-foreground">
            @{viewer.handle}
          </p>
        </div>
      </div>
      <ProfileSnow className="[mask-image:linear-gradient(to_bottom,black_70%,transparent)]" />
    </div>
  );
}

export function RewardPreview({
  day,
  year,
  viewer,
}: {
  day: number;
  year: number;
  viewer: Viewer;
}) {
  if (day === BADGE_DAY) return <BadgePreview viewer={viewer} year={year} />;
  if (day === FRAME_DAY) return <FramePreview viewer={viewer} />;
  return <SnowPreview viewer={viewer} />;
}
