import { useEffect, useState } from "react";
import { Link } from "react-router";
import { LoaderCircle, MailCheck, MailX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { usePageTitle } from "@/hooks/use-page-title";
import { api, errorMessage, type Session } from "@/lib/api";

type Check = { state: "loading" } | { state: "failed" } | { state: "done"; valid: boolean; inviter: string };

export function InvitePage({ code, session }: { code: string; session: Session | null }) {
  usePageTitle("Invite");
  const [check, setCheck] = useState<Check>({ state: "loading" });
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api.checkInvite(code, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setCheck({
          state: "done",
          valid: result.valid,
          inviter: result.inviter?.displayName || result.inviter?.handle || "",
        });
      },
      () => {
        if (!controller.signal.aborted) setCheck({ state: "failed" });
      },
    );
    return () => controller.abort();
  }, [code]);

  async function redeem() {
    setRedeeming(true);
    setError("");
    try {
      await api.redeemInvite(code);
      window.location.assign("/");
    } catch (reason) {
      setError(errorMessage(reason));
      setRedeeming(false);
    }
  }

  const authenticated = session?.authenticated === true;
  const needsOnboarding = authenticated && session.needsOnboarding;
  const pending = authenticated && !session.needsOnboarding && session.pendingApproval;
  const member = authenticated && !session.needsOnboarding && !session.pendingApproval;

  let body;
  if (check.state === "loading") {
    body = (
      <div className="flex justify-center py-6" role="status" aria-label="Checking invite">
        <LoaderCircle className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
      </div>
    );
  } else if (check.state === "failed") {
    body = <p className="text-sm text-destructive" role="alert">Could not check this invite. Try again later.</p>;
  } else if (!check.valid) {
    body = (
      <>
        <MailX className="size-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-xl font-semibold">This invite is not valid</h1>
        <p className="text-sm text-muted-foreground">
          The link may have expired, been used already or been revoked. Ask the person who sent it for a new one.
        </p>
        <Link to="/" className={buttonVariants({ variant: "outline" })}>Go to ysocial</Link>
      </>
    );
  } else {
    body = (
      <>
        <MailCheck className="size-8 text-primary" aria-hidden="true" />
        <h1 className="text-xl font-semibold">
          {check.inviter ? `${check.inviter} invited you to ysocial` : "You are invited to ysocial"}
        </h1>
        {member ? (
          <>
            <p className="text-sm text-muted-foreground">You already have full access with this account.</p>
            <Link to="/" className={buttonVariants()}>Go to ysocial</Link>
          </>
        ) : pending ? (
          <>
            <p className="text-sm text-muted-foreground">
              Use this invite to skip the waitlist and get access right away.
            </p>
            <Button disabled={redeeming} onClick={() => void redeem()}>
              {redeeming && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              Use invite
            </Button>
          </>
        ) : needsOnboarding ? (
          <>
            <p className="text-sm text-muted-foreground">
              Finish creating your profile. Sign in again with this link to apply the invite.
            </p>
            <a href={`/auth/login?invite=${encodeURIComponent(code)}`} className={buttonVariants()}>
              Continue with CNS
            </a>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">To accept your invite you need to create an account.</p>
            <a href={`/auth/login?invite=${encodeURIComponent(code)}`} className={buttonVariants()}>
              Accept invite
            </a>
            <p className="text-xs text-muted-foreground">
              By signing up you confirm that you are at least 16 and accept the{" "}
              <a href="/legal/terms" className="underline underline-offset-4">Terms</a>. See the{" "}
              <a href="/legal/privacy" className="underline underline-offset-4">privacy policy</a>.
            </p>
          </>
        )}
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      </>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col items-center gap-4 px-4 py-16 text-center">
      {body}
    </main>
  );
}
