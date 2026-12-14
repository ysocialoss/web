import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, ArrowRight, Bell, Check, Clock, LoaderCircle, SlidersHorizontal } from "lucide-react";
import { PronounsField } from "@/features/profile/pronouns-field";
import { useHandleAvailability } from "@/features/profile/use-handle-availability";
import { enablePush, supportsPush } from "@/features/notifications/enable-push";
import { declineNotificationPrompt } from "@/features/notifications/notification-prompt";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { toast } from "@/components/ui/toast-manager";
import { usePageTitle } from "@/hooks/use-page-title";
import { api } from "@/lib/api";
import { AuthShell, AuthSteps, InitialAvatar } from "./auth-shell";
import { forgetInvite, readInvite } from "./invite-intent";
import { FeedDataLists } from "./feed-data-lists";
import { pronounPresets, pronounsFor, type PronounChoice } from "./onboarding-choices";
import type { AuthState } from "./use-auth";

const stepLabels = ["Handle", "You", "Your feed"] as const;
const feedChoices = [
  { personalize: true, title: "Tune it for me", text: "A feed that learns what you like", Icon: SlidersHorizontal },
  { personalize: false, title: "Keep it simple", text: "Latest posts, nothing recorded", Icon: Clock },
];
const stickers = [
  { tag: "hey you", tone: "sky" },
  { tag: "all optional", tone: "white" },
  { tag: "last one", tone: "white" },
] as const;

export function OnboardingPage({
  auth,
  suggestedHandle,
  suggestedDisplayName = "",
}: {
  auth: Pick<AuthState, "busy" | "error" | "onboard" | "logout" | "discardSignup">;
  suggestedHandle: string;
  suggestedDisplayName?: string;
}) {
  usePageTitle("Set up your profile");
  const [invite] = useState(readInvite);
  const [step, setStep] = useState(0);
  const [handle, setHandle] = useState(suggestedHandle);
  const [displayName, setDisplayName] = useState(suggestedDisplayName.slice(0, 80));
  const [pronounChoice, setPronounChoice] = useState<PronounChoice>("skip");
  const [customPronouns, setCustomPronouns] = useState("");
  const [notify, setNotify] = useState(false);
  const [notifyNote, setNotifyNote] = useState("");
  const [picked, setPicked] = useState<boolean | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const navigate = useNavigate();
  const title = useRef<HTMLHeadingElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  const pickedButton = useRef<HTMLButtonElement>(null);
  const availability = useHandleAvailability(handle);
  const handleTaken = availability === "taken";
  const handleReady = availability === "available" || availability === "error";
  const pronounsReady = pronounChoice !== "custom" || customPronouns.trim() !== "";
  const labels = invite ? ["Invite", ...stepLabels] : stepLabels;
  const offset = invite ? 1 : 0;
  const pushAvailable = supportsPush();
  const sticker = stickers[step];
  const pickedChoice = feedChoices.find((choice) => choice.personalize === picked);

  useEffect(() => {
    title.current?.focus();
  }, [step]);

  useEffect(() => {
    if (picked === null) return;
    (confirming ? confirmation : pickedButton).current?.focus();
  }, [picked, confirming]);

  async function toggleNotifications() {
    setNotifyNote("");
    if (notify) return setNotify(false);
    if (Notification.permission === "default") {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setNotifyNote("Your browser said no. You can allow them later in settings.");
        return;
      }
    } else if (Notification.permission === "denied") {
      setNotifyNote("Notifications are blocked in your browser's site settings.");
      return;
    }
    setNotify(true);
  }

  async function finish(personalize: boolean) {
    if (auth.busy) return;
    setSaving(true);
    const done = await auth.onboard(handle, pronounsFor(pronounChoice, customPronouns), displayName.trim(), async (userId) => {
      await api.setFeedPreferences(personalize).catch(() => undefined);
      if (!pushAvailable) return;
      if (notify) await enablePush().catch(() => undefined);
      else declineNotificationPrompt(userId);
    });
    if (done) forgetInvite();
    else setSaving(false);
  }
  async function discard() {
    const done = await auth.discardSignup(() => navigate("/", { replace: true }));
    if (!done) return false;
    forgetInvite();
    toast.add({ type: "success", title: "Account deleted", description: "Everything we got from your login is gone." });
    return true;
  }

  return (
    <AuthShell
      label="Set up your profile"
      tag={sticker.tag}
      tone={sticker.tone}
      size={step === 2 ? "wide" : undefined}
      action={
        <span className="ap-top-actions">
          <button type="button" className="ap-top-link" disabled={auth.busy} onClick={() => setDiscarding(true)}>Delete account</button>
          <button type="button" className="ap-top-link" disabled={auth.busy} onClick={auth.logout}>Log out</button>
        </span>
      }
    >
      <AuthSteps labels={labels} current={step + offset} />
      {invite && step === 0 && (
        <p className="ap-flag"><InitialAvatar name={invite.inviter} />Invited by {invite.inviter}</p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (step === 0 && handleReady) setStep(1);
          else if (step === 1 && pronounsReady) setStep(2);
        }}
      >
        {step === 0 && (
          <>
            <h1 ref={title} tabIndex={-1} className="ap-title">Pick your handle</h1>
            <p className="ap-text">It's how people find you and tag you.</p>
            <div className="ap-field">
              <label htmlFor="onboarding-handle" className="ap-label">Handle</label>
              <span className="ap-input">
                <span className="ap-input-prefix" aria-hidden="true">@</span>
                <input
                  id="onboarding-handle"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={handle}
                  onChange={(event) => setHandle(event.target.value)}
                  pattern="[a-z0-9_]{3,32}"
                  minLength={3}
                  maxLength={32}
                  required
                  aria-describedby="onboarding-handle-hint"
                  aria-invalid={handleTaken || undefined}
                />
                {availability === "available" && <Check className="ap-input-ok" aria-hidden="true" />}
              </span>
              <span
                id="onboarding-handle-hint"
                role="status"
                className="ap-hint"
                data-tone={handleTaken ? "bad" : availability === "available" ? "ok" : undefined}
              >
                {handleTaken
                  ? "Someone got there first. Try another one."
                  : availability === "checking"
                    ? "Checking…"
                    : availability === "available"
                      ? "Nice, it's yours."
                      : "3 to 32 lowercase letters, numbers or underscores."}
              </span>
            </div>
            <div className="ap-field">
              <label htmlFor="onboarding-name" className="ap-label">Display name<small>optional</small></label>
              <span className="ap-input">
                <input
                  id="onboarding-name"
                  value={displayName}
                  maxLength={80}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </span>
            </div>
            <div className="ap-nav">
              <button type="submit" className="sticker-button sticker-cut ap-next" disabled={!handleReady}>
                Continue<ArrowRight aria-hidden="true" />
              </button>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h1 ref={title} tabIndex={-1} className="ap-title">Make it yours</h1>
            <p className="ap-text">Skip whatever you like, you can change it later.</p>
            <div className="ap-field" role="group" aria-labelledby="onboarding-pronouns">
              <span id="onboarding-pronouns" className="ap-label">Pronouns</span>
              <div className="ap-chips">
                {(["skip", ...pronounPresets, "custom"] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    className="ap-chip"
                    aria-pressed={pronounChoice === choice}
                    onClick={() => setPronounChoice(choice)}
                  >
                    {choice === "skip" ? "Skip" : choice === "custom" ? "Something else" : choice}
                  </button>
                ))}
              </div>
              {pronounChoice === "custom" && (
                <div className="ap-custom">
                  <PronounsField value={customPronouns} onChange={setCustomPronouns} required hideLabel />
                </div>
              )}
            </div>
            {pushAvailable && (
              <>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notify}
                  className="ap-toggle"
                  onClick={() => void toggleNotifications()}
                >
                  <Bell aria-hidden="true" />
                  <span className="ap-toggle-copy">
                    <b>Notifications</b>
                    <span>Replies, likes and new followers.</span>
                  </span>
                  <span className="ap-switch" aria-hidden="true" />
                </button>
                {notifyNote && <p role="status" className="ap-hint mt-2">{notifyNote}</p>}
              </>
            )}
            <div className="ap-nav">
              <button type="button" className="ap-back" onClick={() => setStep(0)}>
                <ArrowLeft aria-hidden="true" />Back
              </button>
              <button type="submit" className="sticker-button sticker-cut ap-next" disabled={!pronounsReady}>
                Continue<ArrowRight aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </form>
      {step === 2 && (
        <>
          <h1 ref={title} tabIndex={-1} className="ap-title">Your feed, your call</h1>
          <p className="ap-text">We can tune your feed to what you're into. Here's the whole deal.</p>
          <FeedDataLists />
          <div className="ap-decide">
            <div
              className="ap-choice"
              data-shown={!confirming || undefined}
              data-returning={(!confirming && picked !== null) || undefined}
              inert={confirming}
            >
              {feedChoices.map(({ personalize, title, text, Icon }) => (
                <button
                  key={title}
                  ref={picked === personalize ? pickedButton : undefined}
                  type="button"
                  data-main={personalize ? "" : undefined}
                  data-picked={(confirming && picked === personalize) || undefined}
                  disabled={auth.busy}
                  onClick={() => {
                    setPicked(personalize);
                    setConfirming(true);
                  }}
                >
                  <b><Icon aria-hidden="true" />{title}</b>
                  <span>{text}</span>
                </button>
              ))}
            </div>
            <div
              ref={confirmation}
              role="group"
              tabIndex={-1}
              aria-labelledby="onboarding-confirm-title"
              aria-describedby="onboarding-confirm-text"
              className="ap-confirm"
              data-shown={confirming || undefined}
              inert={!confirming}
            >
              <div>
                <b id="onboarding-confirm-title">{pickedChoice?.title}?</b>
                <span id="onboarding-confirm-text">{pickedChoice?.text}</span>
              </div>
              <div className="ap-confirm-actions">
                <Button type="button" variant="outline" size="lg" disabled={auth.busy} onClick={() => setConfirming(false)}>Cancel</Button>
                <Button type="button" size="lg" disabled={auth.busy} onClick={() => picked !== null && void finish(picked)}>
                  {saving && <LoaderCircle className="ap-spin" aria-hidden="true" />}
                  Confirm
                </Button>
              </div>
            </div>
          </div>
          <p className="ap-legal">
            By confirming, you state that you're 16 or older and accept the{" "}
            <Link to="/legal/terms?lang=en" target="_blank">terms</Link>. More in the{" "}
            <Link to="/legal/privacy?lang=en" target="_blank">privacy policy</Link>.
          </p>
          {auth.error && <p role="alert" className="ap-error">{auth.error}</p>}
          <div className="ap-nav">
            <button type="button" className="ap-back" disabled={auth.busy} onClick={() => {
              setPicked(null);
              setConfirming(false);
              setStep(1);
            }}>
              <ArrowLeft aria-hidden="true" />Back
            </button>
          </div>
        </>
      )}
      <ConfirmationDialog
        open={discarding}
        onOpenChange={setDiscarding}
        title="Delete your account?"
        description="You haven't finished setting up, so this only removes what we got from your login, like your name and picture. You can sign up again any time."
        confirmLabel="Delete account"
        destructive
        onConfirm={discard}
        error={auth.error}
      />
    </AuthShell>
  );
}

