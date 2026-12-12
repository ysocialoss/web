import type { BannerCrop, Paint, userSchema } from "./api";
import type { z } from "zod/mini";
import type { NavigationItem } from "./navigation-items";

/*
 * Shapes of the plain objects `@ysocialoss/shared` resolves to. Its TypeScript definitions type
 * them as `any`, so call sites annotate results with these, e.g.
 * `const session: Session = await AuthApi.session(signal)`.
 */

/** A user as embedded in posts, activity and profiles (`AuthApi.onboard`). */
export type User = z.infer<typeof userSchema>;

/** A paint in the catalog with the current user's ownership (`PaintsApi.paints`). */
export type CatalogPaint = Paint & {
  isFree: boolean;
  owned: boolean;
};

/** The signed-in user, with the settings only they can see. */
export type SessionUser = User & {
  pronouns: string;
  bannerUrl: string | null;
  bannerCrop: BannerCrop | null;
  /** `null` means the default navigation. */
  navigation: NavigationItem[] | null;
  feedPersonalize: boolean;
  namePaintsDisabled: boolean;
  namePaintAnimationsDisabled: boolean;
};

/** The name paint settings of a [SessionUser]. */
export type NamePaintPreference = "namePaintsDisabled" | "namePaintAnimationsDisabled";

/** `GET /auth/me` (`AuthApi.session`), with defaults filled in. */
export type Session =
  | { authenticated: false }
  | {
      authenticated: true;
      needsOnboarding: true;
      user: null;
      avatarUrl: string | null;
      suggestedHandle: string;
      suggestedDisplayName: string;
      termsVersion: string;
    }
  | {
      authenticated: true;
      needsOnboarding: false;
      pendingApproval: boolean;
      translation: boolean;
      ban: {
        /** ISO 8601. */
        at: string;
        reason: string | null;
        by: string | null;
        byProfileHandle: string | null;
      } | null;
      user: SessionUser;
      avatarUrl: string | null;
      suggestedHandle: string;
      termsCurrent: boolean | null;
      termsVersion: string;
      feedChoiceNeeded: boolean;
    };

/** Whether activity personalizes the feed (`FeedApi.preferences`, `FeedApi.setPersonalize`). */
export type FeedPreferences = {
  personalize: boolean;
  /** Whether the feed choice was answered; always `true` after `setPersonalize`. */
  chosen: boolean;
  /** After `setPersonalize` only: how many recorded events were deleted. */
  cleared: number | null;
};
