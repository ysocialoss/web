import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router";
import { Clock, RotateCcw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { IconButton } from "@/components/ui/icon-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast-manager";
import { AccountGates, ModerationNoticeBanner } from "@/features/legal/account-gates";
import type { AuthState } from "./use-auth";

export function ApprovalBanner() {
  return (
    <Alert className="flex shrink-0 items-center justify-center gap-2 rounded-none border-x-0 border-t-0 py-1.5">
      <AlertTitle className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <Clock className="size-4" aria-hidden="true" />
        You're on the waitlist.
      </AlertTitle>
      <AlertDescription className="hidden whitespace-nowrap sm:block">
        Look around, we'll let you know when you're in.
      </AlertDescription>
    </Alert>
  );
}

export function Account({ auth }: { auth: AuthState }) {
  const { session } = auth;
  const location = useLocation();
  const { showApprovalWelcome, dismissApprovalWelcome } = auth;
  useEffect(() => {
    if (!showApprovalWelcome) return;
    toast.add({ type: "success", title: "You're in!", description: "You're off the waitlist. Go say hi." });
    dismissApprovalWelcome();
  }, [showApprovalWelcome, dismissApprovalWelcome]);
  const onLegalPage = ["/legal/", "/contact", "/report"].some((prefix) => location.pathname.startsWith(prefix));
  const onAuthPage = location.pathname === "/onboarding" || location.pathname.startsWith("/invite/");
  if (session?.authenticated && session.needsOnboarding && !onLegalPage) {
    return onAuthPage ? null : <Navigate to="/onboarding" replace />;
  }
  const ban = session?.authenticated && !session.needsOnboarding ? session.ban : null;
  const userId = session?.authenticated && !session.needsOnboarding ? session.user.id : null;
  const gates = onLegalPage ? null : <AccountGates auth={auth} />;
  return (
    <section
      className="mx-auto max-w-xl space-y-3 empty:hidden [&:has(>*)]:mb-6"
      aria-label="Account access"
    >
      {gates}
      {userId && <ModerationNoticeBanner userId={userId} />}
      {ban && <BanNotice key={ban.at} ban={ban} />}
      {auth.error && (
        <div className="flex items-center justify-between gap-2">
          <p role="alert" className="text-sm text-destructive">
            {auth.error}
          </p>
          <IconButton label="Retry account" onClick={() => void auth.reload()}>
            <RotateCcw />
          </IconButton>
        </div>
      )}
    </section>
  );
}

function BanNotice({ ban }: { ban: { at: string; reason: string | null; by: string | null; byProfileHandle: string | null } }) {
  const [open, setOpen] = useState(true);
  const date = new Date(ban.at);
  const formattedDate = new Intl.DateTimeFormat(undefined, {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted p-4 text-sm">
        <span className="font-semibold">Your account is banned</span>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>View details</Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>You've been banned</DialogTitle>
            <DialogDescription>You can still browse ysocial.</DialogDescription>
          </DialogHeader>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="font-semibold">Reason</dt>
              <dd className="wrap-anywhere whitespace-pre-wrap">{ban.reason || "No reason provided."}</dd>
            </div>
            <div>
              <dt className="font-semibold">When</dt>
              <dd><time dateTime={ban.at}>{formattedDate}</time></dd>
            </div>
            <div>
              <dt className="font-semibold">Banned by</dt>
              <dd>
                {ban.byProfileHandle ? (
                  <Link className="font-medium underline-offset-4 hover:underline focus-visible:underline"
                    to={`/@${ban.byProfileHandle}`} onClick={() => setOpen(false)}>
                    {ban.by}
                  </Link>
                ) : ban.by ?? "Moderation team"}
              </dd>
            </div>
          </dl>
          <Button variant="outline" onClick={() => setOpen(false)}>Continue browsing</Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
