import type { MouseEventHandler } from "react";
import { LegalMenu } from "@/components/layout/legal-menu";
import { SiteLogoLink, SiteLogoMark, SiteWordmark } from "@/components/layout/site-wordmark";
import { AccountMenu } from "@/features/auth/account-menu";
import type { AuthState } from "@/features/auth/use-auth";
import { NotificationsBell } from "@/features/notifications/notifications";

export function TopBar({ auth, onLogoClick }: { auth: AuthState; onLogoClick: MouseEventHandler<HTMLAnchorElement> }) {
  const { session } = auth;
  const signedIn = session?.authenticated && !session.needsOnboarding;
  return (
    <div className="mb-2 hidden w-full items-center justify-between md:flex">
      <SiteLogoLink
        onHomeClick={onLogoClick}
        tooltipSide="bottom"
        className="w-fit cursor-pointer rounded-lg p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {(variation) => (
          <>
            <SiteLogoMark variation={variation} className="lg:hidden" />
            <SiteWordmark rem={7.75} variation={variation} className="hidden lg:block" />
          </>
        )}
      </SiteLogoLink>
      {session !== null && (
        <div className="flex items-center gap-2">
          <LegalMenu />
          {signedIn && <NotificationsBell className="size-9" />}
          <AccountMenu auth={auth} />
        </div>
      )}
    </div>
  );
}
