import { useEffect, useRef, useState } from "react";
import { api, errorMessage, postImageUrl } from "@/lib/api";
import { rememberImageMeta } from "@/lib/post-image-meta";

const maxImages = 4;
const maxBytes = 8 * 1024 * 1024;
export const postImageAccept = "image/jpeg,image/png,image/webp";

type CheckingImage = { status: "checking"; file: File; previewUrl: string };
type ReadyImage = { status: "ready"; id: string; previewUrl: string; file?: File };
type ImageDraft = CheckingImage | ReadyImage;

function discard(id: string) {
  void api.discardPostImage(id).catch(() => {
    // The server expires drafts that could not be removed.
  });
}

export function usePostImageDrafts(viewerId: string | null) {
  const [cards, setCards] = useState<ImageDraft[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ draft: ReadyImage; file: File } | null>(null);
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
    if (!files.length || !viewerId || active.current || editing) return;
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
    void upload(usable);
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
          const ready: ReadyImage = { status: "ready", id, previewUrl: draft.previewUrl, file: draft.file };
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

  async function edit(draft: ReadyImage) {
    if (active.current || editing) return;
    setError("");
    try {
      let file = draft.file;
      if (!file) {
        const response = await fetch(draft.previewUrl);
        if (!response.ok) throw new Error("Image unavailable");
        const blob = await response.blob();
        file = new File([blob], "image", { type: blob.type });
      }
      setEditing({ draft, file });
    } catch {
      setError("This image could not be opened for editing.");
    }
  }

  async function confirmEdit(file: File) {
    const target = editing?.draft;
    setEditing(null);
    if (!target || active.current) return;
    if (file.size > maxBytes) {
      setError(`${file.name} exceeds the 8 MB limit.`);
      return;
    }
    const pending: CheckingImage = { status: "checking", file, previewUrl: URL.createObjectURL(file) };
    const controller = new AbortController();
    active.current = controller;
    update(drafts.current.map((card) => card === target ? pending : card));
    try {
      const meta = await api.uploadPostImage(file, controller.signal);
      rememberImageMeta([meta]);
      if (controller.signal.aborted) {
        discard(meta.id);
        return;
      }
      const ready: ReadyImage = { status: "ready", id: meta.id, previewUrl: pending.previewUrl, file };
      update(drafts.current.map((card) => card === pending ? ready : card));
      URL.revokeObjectURL(target.previewUrl);
      discard(target.id);
    } catch (cause) {
      if (controller.signal.aborted) return;
      URL.revokeObjectURL(pending.previewUrl);
      update(drafts.current.map((card) => card === pending ? target : card));
      setError(`${errorMessage(cause)}`);
    } finally {
      if (active.current === controller) active.current = null;
    }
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
  const busy = cards.some((card) => card.status === "checking") || editing !== null;
  return {
    cards, ids, busy, error, add, remove, replace, handOff, edit,
    full: cards.length >= maxImages,
    editing: editing?.file ?? null,
    confirmEdit,
    cancelEdit: () => setEditing(null),
  };
}
