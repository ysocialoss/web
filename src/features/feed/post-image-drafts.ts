import { useEffect, useRef, useState } from "react";
import { api, errorMessage, postImageUrl } from "@/lib/api";
import { rememberImageMeta } from "@/lib/post-image-meta";
import { isAnimated } from "@/features/dms/dm-images";

const maxImages = 4;
const maxBytes = 8 * 1024 * 1024;
export const postImageAccept = "image/jpeg,image/png,image/webp";

type CheckingImage = { status: "checking"; file: File; previewUrl: string };
type ReadyImage = { status: "ready"; id: string; previewUrl: string };
type ImageDraft = CheckingImage | ReadyImage;

function discard(id: string) {
  void api.discardPostImage(id).catch(() => {
    // The server expires drafts that could not be removed.
  });
}

export function usePostImageDrafts(viewerId: string | null) {
  const [cards, setCards] = useState<ImageDraft[]>([]);
  const [error, setError] = useState("");
  const [review, setReview] = useState<File[]>([]);
  const reviewing = useRef<File[]>([]);
  const approved = useRef<File[]>([]);
  const drafts = useRef<ImageDraft[]>([]);
  const active = useRef<AbortController | null>(null);

  function update(next: ImageDraft[]) {
    drafts.current = next;
    setCards(next);
  }

  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
    for (const draft of drafts.current) {
      URL.revokeObjectURL(draft.previewUrl);
      if (draft.status === "ready") discard(draft.id);
    }
    drafts.current = [];
  }, []);

  async function add(files: File[]) {
    if (!files.length || !viewerId || active.current || reviewing.current.length) return;
    const available = maxImages - drafts.current.length;
    if (files.length > available) {
      setError("You can attach up to four images.");
      return;
    }
    setError("");
    const usable = files.filter((file) => {
      if (file.size <= maxBytes) return true;
      setError(`${file.name} exceeds the 8 MB limit.`);
      return false;
    });
    const reviewable: File[] = [];
    const direct: File[] = [];
    for (const file of usable) {
      const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
      (isAnimated(file.type, head) ? direct : reviewable).push(file);
    }
    if (!reviewable.length) {
      void upload(direct);
      return;
    }
    approved.current = direct;
    setReviewQueue(reviewable);
  }

  function setReviewQueue(next: File[]) {
    reviewing.current = next;
    setReview(next);
  }

  function advanceReview(accepted?: File) {
    if (accepted) {
      if (accepted.size > maxBytes) setError(`${accepted.name} exceeds the 8 MB limit.`);
      else approved.current.push(accepted);
    }
    const rest = reviewing.current.slice(1);
    setReviewQueue(rest);
    if (rest.length) return;
    const batch = approved.current;
    approved.current = [];
    void upload(batch);
  }

  async function upload(files: File[]) {
    if (!files.length || active.current) return;
    const pending: CheckingImage[] = files.map((file) => ({
      status: "checking",
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    const controller = new AbortController();
    active.current = controller;
    update([...drafts.current, ...pending]);
    try {
      for (const draft of pending) {
        try {
          const meta = await api.uploadPostImage(draft.file, controller.signal);
          const { id } = meta;
          rememberImageMeta([meta]);
          if (controller.signal.aborted) {
            discard(id);
            return;
          }
          const ready: ReadyImage = { status: "ready", id, previewUrl: draft.previewUrl };
          update(drafts.current.map((card) => card === draft ? ready : card));
        } catch (cause) {
          if (controller.signal.aborted) return;
          URL.revokeObjectURL(draft.previewUrl);
          update(drafts.current.filter((card) => card !== draft));
          setError(`${draft.file.name}. ${errorMessage(cause)}`);
        }
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
      }
    }
  }

  function remove(draft: ReadyImage) {
    URL.revokeObjectURL(draft.previewUrl);
    update(drafts.current.filter((card) => card !== draft));
    setError("");
    discard(draft.id);
  }

  function replace(ids: string[]) {
    for (const draft of drafts.current) {
      URL.revokeObjectURL(draft.previewUrl);
      if (draft.status === "ready" && !ids.includes(draft.id)) discard(draft.id);
    }
    update(ids.map((id) => ({ status: "ready", id, previewUrl: postImageUrl(id) })));
    setError("");
  }

  function handOff() {
    drafts.current.forEach((draft) => URL.revokeObjectURL(draft.previewUrl));
    update([]);
    setError("");
  }

  const ids = cards.filter((card) => card.status === "ready").map((card) => card.id);
  const busy = cards.some((card) => card.status === "checking") || review.length > 0;
  return {
    cards, ids, busy, error, add, remove, replace, handOff,
    full: cards.length >= maxImages,
    reviewing: review[0] ?? null,
    confirmReview: (file: File) => advanceReview(file),
    skipReview: () => advanceReview(),
  };
}
