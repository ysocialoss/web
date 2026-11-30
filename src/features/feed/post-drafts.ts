import { useEffect, useSyncExternalStore } from "react";
import { api, type PostDraft, type PostDraftInput } from "@/lib/api";

const DAY_MS = 24 * 60 * 60 * 1000;
export const DRAFT_EXPIRY_WARNING_DAYS = 30;

type State = { viewerId: string | null; drafts: PostDraft[]; loaded: boolean };

let state: State = { viewerId: null, drafts: [], loaded: false };
let loading: AbortController | null = null;
const listeners = new Set<() => void>();

function update(next: State) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function ensureLoaded(viewerId: string) {
  if (state.viewerId === viewerId && (state.loaded || loading)) return;
  loading?.abort();
  const controller = new AbortController();
  loading = controller;
  update({ viewerId, drafts: [], loaded: false });
  api
    .postDrafts(controller.signal)
    .then(({ drafts }) => {
      if (controller.signal.aborted) return;
      loading = null;
      update({ viewerId, drafts, loaded: true });
    })
    .catch(() => {
      if (loading === controller) loading = null;
    });
}

export function usePostDrafts(viewerId: string | null) {
  const snapshot = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (viewerId) ensureLoaded(viewerId);
  }, [viewerId]);
  return snapshot.viewerId === viewerId ? snapshot.drafts : [];
}

export async function refreshPostDrafts(viewerId: string) {
  const { drafts } = await api.postDrafts();
  update({ viewerId, drafts, loaded: true });
  return drafts;
}

export async function savePostDraft(viewerId: string, input: PostDraftInput, id?: string) {
  const saved = await api.savePostDraft(input, id);
  const others = state.viewerId === viewerId ? state.drafts.filter((draft) => draft.id !== saved.id) : [];
  update({ viewerId, drafts: [saved, ...others], loaded: state.viewerId === viewerId ? state.loaded : false });
  return saved;
}

export function forgetPostDraft(id: string) {
  update({ ...state, drafts: state.drafts.filter((draft) => draft.id !== id) });
}

export async function deletePostDraft(id: string) {
  await api.deletePostDraft(id);
  forgetPostDraft(id);
}

export function draftDaysLeft(draft: PostDraft, now = Date.now()) {
  return Math.max(0, Math.ceil((new Date(draft.expiresAt).getTime() - now) / DAY_MS));
}

export function draftExpiresSoon(draft: PostDraft, now = Date.now()) {
  return draftDaysLeft(draft, now) <= DRAFT_EXPIRY_WARNING_DAYS;
}
