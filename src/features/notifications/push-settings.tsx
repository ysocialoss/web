import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";

import { enablePush, registerPushWorker, supportsPush as supported } from "./enable-push";
type PushState =
  | "loading"
  | "unsupported"
  | "unconfigured"
  | "blocked"
  | "enabled"
  | "disabled";

export function PushSettings() {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (!supported()) {
        setState("unsupported");
        return;
      }
      try {
        const registration = await registerPushWorker();
        const subscription = await registration.pushManager.getSubscription();
        const config = await api.pushConfig(
          subscription?.endpoint,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setState(
          !config.publicKey
            ? "unconfigured"
            : Notification.permission === "denied"
              ? "blocked"
              : config.subscribed && !!subscription
                ? "enabled"
                : "disabled",
        );
      } catch (reason) {
        if (!controller.signal.aborted) {
          setState("disabled");
          setError(errorMessage(reason));
        }
      }
    }
    void load();
    const reload = () => {
      void load();
    };
    window.addEventListener("push-settings-updated", reload);
    return () => {
      controller.abort();
      window.removeEventListener("push-settings-updated", reload);
    };
  }, []);
  async function toggle() {
    setBusy(true);
    setError("");
    try {
      const result = await enablePush();
      setState(
        result === "granted"
          ? "enabled"
          : result === "denied"
            ? "blocked"
            : result === "unconfigured"
              ? "unconfigured"
              : "disabled",
      );
    } catch (reason) {
      setError(
        reason instanceof DOMException ? reason.message : errorMessage(reason),
      );
    } finally {
      setBusy(false);
    }
  }
  const status = {
    loading: "Loading…",
    unsupported: "Unavailable",
    unconfigured: "Unavailable",
    blocked: "Blocked",
    enabled: "On",
    disabled: "Allow",
  }[state];
  return (
    <div>
      <div className="flex items-center gap-3">
        <BellRing
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <p className="min-w-0 flex-1 text-sm font-medium">
          {state === "blocked"
            ? "Enable notifications in your browser settings."
            : state === "enabled"
              ? "Notifications are on"
              : state === "unsupported" || state === "unconfigured"
                ? "Not available in this browser"
                : "Allow notifications"}
        </p>
        {!["blocked", "unsupported", "unconfigured"].includes(state) && (
          <Button
            variant="outline"
            size="sm"
            disabled={busy || state !== "disabled"}
            onClick={() => void toggle()}
          >
            {busy ? "Saving…" : status}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
