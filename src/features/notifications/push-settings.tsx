import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { api, errorMessage } from "@/lib/api";

import { disablePush, enablePush, registerPushWorker, supportsPush as supported } from "./enable-push";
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
  async function change(next: boolean) {
    setBusy(true);
    setError("");
    try {
      if (next) {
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
      } else {
        await disablePush();
        setState("disabled");
      }
    } catch (reason) {
      setError(
        reason instanceof DOMException ? reason.message : errorMessage(reason),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="flex items-center gap-3">
        <BellRing
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <p id="push-switch-label" className="min-w-0 flex-1 text-sm font-medium">
          {state === "blocked"
            ? "Enable notifications in your browser settings."
            : state === "unsupported" || state === "unconfigured"
              ? "Not available in this browser"
              : "Push notifications on this device"}
        </p>
        {!["blocked", "unsupported", "unconfigured"].includes(state) && (
          <Switch
            aria-labelledby="push-switch-label"
            checked={state === "enabled"}
            disabled={busy || state === "loading"}
            onCheckedChange={(checked) => void change(checked)}
          />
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
