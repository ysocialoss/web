import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api, errorMessage, type Translation } from "./api";

let available = false;
const listeners = new Set<() => void>();

export function setTranslationAvailable(next: boolean) {
  if (available === next) return;
  available = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useTranslationAvailable = () => useSyncExternalStore(subscribe, () => available, () => false);

export function targetLanguage() {
  return (navigator.language || "en").split("-")[0].toLowerCase();
}

export function languageName(code: string) {
  try {
    return new Intl.DisplayNames([navigator.language || "en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export type PostTranslation = {
  status: "idle" | "loading" | "done" | "error";
  shown: boolean;
  result: Translation | null;
  error: string;
  toggle: () => void;
  show: () => void;
  hide: () => void;
};

export function usePostTranslation(postId: string, content: string): PostTranslation {
  const [state, setState] = useState<{ key: string; status: PostTranslation["status"]; shown: boolean; result: Translation | null; error: string }>(
    { key: "", status: "idle", shown: false, result: null, error: "" },
  );
  const key = `${postId}:${content}`;
  const controller = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => controller.current?.abort(), []);
  const current = useMemo(
    () => state.key === key ? state : { key, status: "idle" as const, shown: false, result: null, error: "" },
    [state, key],
  );

  const show = useCallback(() => {
    if (current.result) {
      setState({ ...current, shown: true });
      return;
    }
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    setState({ key, status: "loading", shown: false, result: null, error: "" });
    api.translatePost(postId, targetLanguage(), next.signal).then(
      (result) => {
        if (!next.signal.aborted) setState({ key, status: "done", shown: true, result, error: "" });
      },
      (reason: unknown) => {
        if (!next.signal.aborted) setState({ key, status: "error", shown: false, result: null, error: errorMessage(reason) });
      },
    );
  }, [current, key, postId]);
  const hide = useCallback(() => setState({ ...current, shown: false }), [current]);
  return {
    status: current.status, shown: current.shown, result: current.result, error: current.error,
    show, hide, toggle: current.shown ? hide : show,
  };
}
