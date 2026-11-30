import { useSyncExternalStore } from "react";

type Connection = EventTarget & {
  saveData?: boolean;
  type?: string;
  effectiveType?: string;
};

function connection() {
  if (typeof navigator === "undefined") return undefined;
  return (navigator as Navigator & { connection?: Connection }).connection;
}

export function isMeteredConnection() {
  const current = connection();
  if (!current) return false;
  return (
    current.saveData === true ||
    current.type === "cellular" ||
    current.effectiveType === "slow-2g" ||
    current.effectiveType === "2g"
  );
}

function subscribe(onChange: () => void) {
  const current = connection();
  current?.addEventListener("change", onChange);
  return () => current?.removeEventListener("change", onChange);
}

export function useMeteredConnection() {
  return useSyncExternalStore(subscribe, isMeteredConnection, () => false);
}
