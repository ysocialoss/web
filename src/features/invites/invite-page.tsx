import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, LoaderCircle, Mic, SlidersHorizontal, Users } from "lucide-react";
import { usePageTitle } from "@/hooks/use-page-title";
import { api, errorMessage } from "@/lib/api";
import type { Session } from "@/lib/shared-types";
import { AuthShell, AuthSteps, InitialAvatar } from "@/features/auth/auth-shell";
import { cnsLoginHref, rememberInvite } from "@/features/auth/invite-intent";
import { loginPageHref } from "@/features/auth/login-prompt";

type Check = { state: "loading" } | { state: "failed" } | { state: "done"; valid: boolean; inviter: string; handle: string };

const inviteSteps = ["Invite", "Handle", "You", "Your feed"];

export function InvitePage({ code, session }: { code: string; session: Session | null }) {
  usePageTitle("Invite");
  const navigate = useNavigate();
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
          handle: result.inviter?.handle ?? "",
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
  const inviter = check.state === "done" ? check.inviter : "";

  function accept() {
    const intent = { code, inviter };
    rememberInvite(intent);
    if (needsOnboarding) window.location.assign(cnsLoginHref(intent));
    else void navigate(loginPageHref("invite", inviter || undefined));
  }

  if (check.state === "loading")
    return (
      <AuthShell label="Invite" tag="say why" action={<BackLink />}>
        <div className="ap-loading" role="status" aria-label="Checking invite">
          <LoaderCircle className="ap-spin size-6" aria-hidden="true" />
        </div>
      </AuthShell>
    );

  if (check.state === "failed" || !check.valid)
    return (
      <AuthShell label="Invite" tag="oops" tone="white" action={<BackLink />}>
        <h1 className="ap-title">{check.state === "failed" ? "Couldn't check that" : "This invite's gone"}</h1>
        <p className="ap-text">
          {check.state === "failed"
            ? "Something went wrong on our end. Give it another try in a bit."
            : "It may have expired or been used already. Ask whoever sent it for a fresh one."}
        </p>
        <Link to="/" className="sticker-button sticker-cut ap-go" data-size="lg">Look around anyway</Link>
      </AuthShell>
    );

  return (
    <AuthShell label="Invite" tag="you're in" tone="dark" action={<BackLink />}>
      <AuthSteps labels={inviteSteps} current={0} />
      {inviter && (
        <div className="ap-inviter">
          <InitialAvatar name={inviter} />
          <span className="ap-inviter-copy">
            <b>{inviter}</b>
            {check.handle && <span>@{check.handle} invited you</span>}
          </span>
        </div>
      )}
      <h1 className="ap-title">{member ? "You're already in" : "Skip the line"}</h1>
      <p className="ap-text">
        {member
          ? "Your account already has full access. Go have fun."
          : inviter
            ? `${inviter} saved you a spot. Join ysocial without the waitlist.`
            : "Join ysocial without the waitlist."}
      </p>
      {!member && (
        <ul className="ap-perks">
          <li><SlidersHorizontal aria-hidden="true" />Your feed</li>
          <li><Mic aria-hidden="true" />Voice posts</li>
          <li><Users aria-hidden="true" />Your friends</li>
        </ul>
      )}
      {member ? (
        <Link to="/" className="sticker-button sticker-cut ap-go" data-size="lg">Go to ysocial<ArrowRight aria-hidden="true" /></Link>
      ) : pending ? (
        <button type="button" className="sticker-button sticker-cut ap-go" data-size="lg" disabled={redeeming} onClick={() => void redeem()}>
          {redeeming && <LoaderCircle className="ap-spin" aria-hidden="true" />}
          Use invite
        </button>
      ) : (
        <button type="button" className="sticker-button sticker-cut ap-go" data-size="lg" onClick={accept}>
          Accept invite<ArrowRight aria-hidden="true" />
        </button>
      )}
      {error && <p role="alert" className="ap-error">{error}</p>}
      {!member && <Link to="/" className="ap-later">Nah, just looking</Link>}
    </AuthShell>
  );
}

function BackLink() {
  return <Link to="/" className="ap-top-link">Back to the feed</Link>;
}
