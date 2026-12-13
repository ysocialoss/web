import { useCallback, useEffect, useRef, useState } from "react";
import { Download, File as FileIcon, LoaderCircle, RotateCcw, TriangleAlert, X } from "lucide-react";
import {
  Attachment, AttachmentAction, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle,
} from "@/components/ui/attachment";
import { Progress } from "@/components/ui/progress";
import { BlurhashCanvas, BlurhashImage } from "@/components/blurhash-image";
import { ImageViewer } from "@/features/feed/image-viewer";
import { useMeteredConnection } from "@/lib/metered-connection";
import { cn } from "@/lib/utils";
import { dmApi, dmError } from "./dm-api";
import type { LocalDevice } from "./dm-crypto";
import { decryptFile, encryptFile, fileBinding, fileByteLimit } from "./dm-files";
import { describeImage } from "./dm-image-meta";
import { prepareImage } from "./dm-images";
import { cleanFileName, type MessageFile } from "./message-payload";

/** Images shown inline after decryption; every other type is only offered as a download. */
const previewable = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"]);

export function formatBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10 * 1024 ? 1 : 0)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export type FileDraft = {
  conversationId: string;
  name: string;
  size: number;
  state: "uploading" | "error" | "done";
  progress: number;
  error?: string;
  file?: MessageFile;
  previewUrl?: string;
};

/** Encrypts and uploads one picked file while the person writes an optional caption. */
export function useFileDraft(conversationId: string, device: LocalDevice) {
  const [draft, setDraft] = useState<FileDraft | null>(null);
  const [review, setReview] = useState<File | null>(null);
  const picked = useRef<File | null>(null);
  const prepared = useRef<File | null>(null);
  const upload = useRef<AbortController | null>(null);
  const preview = useRef<string | undefined>(undefined);

  function replacePreview(file?: File) {
    if (preview.current) URL.revokeObjectURL(preview.current);
    preview.current = file?.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
    return preview.current;
  }

  useEffect(() => () => {
    upload.current?.abort();
    if (preview.current) URL.revokeObjectURL(preview.current);
  }, []);
  // Switching conversations drops the abandoned upload; its staged object expires on the server.
  useEffect(() => () => upload.current?.abort(), [conversationId]);

  const start = useCallback(async (file: File) => {
    upload.current?.abort();
    const controller = new AbortController();
    upload.current = controller;
    picked.current = file;
    setDraft({ conversationId, name: cleanFileName(file.name), size: file.size, progress: 0, state: "uploading" });
    // Photos become resized, metadata-free WebP before encryption; other files go as they are.
    const converted = await prepareImage(file);
    if (controller.signal.aborted) return;
    file = converted;
    prepared.current = file;
    const name = cleanFileName(file.name);
    const base = { conversationId, name, size: file.size, progress: 0, previewUrl: replacePreview(file) };
    if (file.size > fileByteLimit) {
      setDraft({ ...base, state: "error", error: "Files can be up to 25 MB." });
      return;
    }
    setDraft({ ...base, state: "uploading" });
    try {
      const id = crypto.randomUUID();
      const mime = /^[\w.+-]+\/[\w.+-]+$/.test(file.type) ? file.type.toLowerCase() : "application/octet-stream";
      const meta = previewable.has(mime) ? await describeImage(file) : null;
      controller.signal.throwIfAborted();
      const { data, key, iv } = await encryptFile(file, fileBinding(conversationId, id));
      controller.signal.throwIfAborted();
      await dmApi.upload(conversationId, device, id, data as Uint8Array<ArrayBuffer>, {
        signal: controller.signal,
        onProgress: (progress) => setDraft((current) => current && { ...current, progress }),
      });
      if (controller.signal.aborted) return;
      setDraft({ ...base, state: "done", progress: 1, file: { id, key, iv, mime, name, size: file.size, ...meta } });
    } catch (error) {
      if (controller.signal.aborted) return;
      setDraft({ ...base, state: "error", error: dmError(error) });
    }
  }, [conversationId, device]);

  const clear = useCallback(() => {
    upload.current?.abort();
    picked.current = null;
    prepared.current = null;
    if (preview.current) URL.revokeObjectURL(preview.current);
    preview.current = undefined;
    setDraft(null);
  }, []);

  const attach = useCallback((file: File) => start(file), [start]);

  const edit = useCallback(() => {
    if (prepared.current?.type.startsWith("image/")) setReview(prepared.current);
  }, []);

  const confirmReview = useCallback((file: File) => {
    setReview(null);
    void start(file);
  }, [start]);

  const cancelReview = useCallback(() => setReview(null), []);

  const retry = useCallback(() => {
    if (picked.current) void start(picked.current);
  }, [start]);

  return {
    draft: draft?.conversationId === conversationId ? draft : null,
    attach, clear, retry, edit, review, confirmReview, cancelReview,
  };
}

export function FileDraftChip({ draft, onRemove, onRetry, onEdit }: { draft: FileDraft; onRemove: () => void; onRetry: () => void; onEdit?: () => void }) {
  return (
    <div className="border-b border-border/70 px-2 py-1.5">
      <Attachment state={draft.state} size="sm" className="max-w-full">
        <AttachmentMedia>
          {draft.state === "uploading" ? <LoaderCircle aria-hidden="true" className="animate-spin" />
            : draft.state === "error" ? <TriangleAlert aria-hidden="true" />
            : draft.previewUrl && onEdit && draft.state === "done" ? (
              <button type="button" aria-label="Edit image" onClick={onEdit}
                className="size-full cursor-pointer rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <img src={draft.previewUrl} alt="" className="size-full rounded-[inherit] object-cover" />
              </button>
            )
            : draft.previewUrl ? <img src={draft.previewUrl} alt="" className="size-full rounded-[inherit] object-cover" />
            : <FileIcon aria-hidden="true" />}
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>{draft.name}</AttachmentTitle>
          <AttachmentDescription role={draft.state === "error" ? "alert" : undefined}>
            {draft.state === "error" ? draft.error
              : draft.state === "uploading" ? `Encrypting and uploading · ${Math.round(draft.progress * 100)}%`
              : `${formatBytes(draft.size)}`}
          </AttachmentDescription>
          {draft.state === "uploading" && <Progress value={Math.round(draft.progress * 100)} aria-label="Upload progress" className="mt-1" />}
        </AttachmentContent>
        <AttachmentActions>
          {draft.state === "error" && draft.size <= fileByteLimit && (
            <AttachmentAction aria-label="Retry upload" onClick={onRetry}><RotateCcw aria-hidden="true" /></AttachmentAction>
          )}
          <AttachmentAction aria-label="Remove file" onClick={onRemove}><X aria-hidden="true" /></AttachmentAction>
        </AttachmentActions>
      </Attachment>
    </div>
  );
}

const decrypted = new Map<string, Blob>();
const decryptedLimit = 24;

function remember(key: string, blob: Blob) {
  decrypted.delete(key);
  decrypted.set(key, blob);
  while (decrypted.size > decryptedLimit) {
    const oldest = decrypted.keys().next().value;
    if (oldest === undefined) break;
    decrypted.delete(oldest);
  }
}

async function openFile(conversationId: string, file: MessageFile, signal: AbortSignal) {
  const key = `${conversationId}:${file.id}`;
  const cached = decrypted.get(key);
  if (cached) return cached;
  const data = await dmApi.download(conversationId, file.id, AbortSignal.any([signal, AbortSignal.timeout(60_000)]));
  const blob = await decryptFile(data as Uint8Array<ArrayBuffer>, file.key, file.iv, file.mime, fileBinding(conversationId, file.id));
  remember(key, blob);
  return blob;
}

export function FileMessage({ file, conversationId }: { file: MessageFile; conversationId: string }) {
  const image = previewable.has(file.mime);
  const metered = useMeteredConnection();
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [url, setUrl] = useState<string>();
  const [viewing, setViewing] = useState(false);
  const loading = useRef<AbortController | null>(null);
  const surface = useRef<HTMLDivElement>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => loading.current?.abort(), []);

  const decrypt = useCallback(async () => {
    if (url) return url;
    if (loading.current) return;
    const request = new AbortController();
    loading.current = request;
    setState("loading");
    try {
      const blob = await openFile(conversationId, file, request.signal);
      const typed = image ? blob : new Blob([blob], { type: "application/octet-stream" });
      if (request.signal.aborted) return;
      const created = URL.createObjectURL(typed);
      setUrl(created);
      setState("ready");
      return created;
    } catch {
      if (!request.signal.aborted) setState("failed");
    } finally {
      loading.current = null;
    }
  }, [conversationId, file, image, url]);

  const automatic = image && !metered && state === "idle";
  useEffect(() => {
    const element = surface.current;
    if (!automatic || !element) return;
    if (typeof IntersectionObserver === "undefined") {
      queueMicrotask(() => void decrypt());
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void decrypt();
      }
    }, { rootMargin: "200px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [automatic, decrypt]);

  async function download() {
    const href = await decrypt();
    if (!href) return;
    const link = document.createElement("a");
    link.href = href;
    link.download = file.name;
    link.rel = "noopener";
    link.click();
  }

  const sized = image && file.width !== undefined && file.height !== undefined;

  if (image && state === "ready" && url) {
    return (
      <>
        <button type="button" className="block max-w-full overflow-hidden rounded-lg" onClick={() => setViewing(true)} aria-label={`Open ${file.name}`}>
          {sized ? (
            <BlurhashImage src={url} alt={file.name} width={file.width!} height={file.height!}
              blurhash={file.blurhash ?? null} maxHeight={288} className="rounded-lg" />
          ) : (
            <img src={url} alt={file.name} className="max-h-72 max-w-full object-contain" />
          )}
        </button>
        <ImageViewer images={[{ src: url, alt: file.name }]} index={viewing ? 0 : null} onIndexChange={() => {}} onClose={() => setViewing(false)} />
      </>
    );
  }

  if (sized) {
    const width = Math.min(file.width!, 288 * (file.width! / file.height!));
    return (
      <div
        ref={surface}
        className="relative block max-w-full overflow-hidden rounded-lg bg-muted"
        style={{ aspectRatio: `${file.width} / ${file.height}`, width: `${width}px` }}
        data-metered={metered ? "" : undefined}
      >
        {file.blurhash && <BlurhashCanvas blurhash={file.blurhash} className="absolute inset-0" />}
        <div className="absolute inset-0 grid place-items-center">
          {state === "loading" || (automatic && state === "idle") ? (
            <span role="status" className="grid size-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm">
              <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
              <span className="sr-only">Loading image</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void decrypt()}
              aria-label={state === "failed" ? `Retry downloading ${file.name}` : `Download ${file.name}`}
              className={cn(
                "flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-2 text-sm font-medium text-white backdrop-blur-sm outline-none",
                "transition-colors hover:bg-black/60 focus-visible:ring-2 focus-visible:ring-ring",
              )}
            >
              {state === "failed" ? <RotateCcw aria-hidden="true" className="size-4" /> : <Download aria-hidden="true" className="size-4" />}
              {state === "failed" ? "Retry" : formatBytes(file.size)}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div ref={surface}>
      <Attachment state={state === "failed" ? "error" : state === "loading" || automatic ? "uploading" : "done"} size="sm" className="max-w-72">
        <AttachmentMedia>
          {state === "loading" || automatic ? <LoaderCircle aria-hidden="true" className="animate-spin" />
            : state === "failed" ? <TriangleAlert aria-hidden="true" /> : <FileIcon aria-hidden="true" />}
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>{file.name}</AttachmentTitle>
          <AttachmentDescription>
            {state === "failed" ? "Couldn’t open this file." : formatBytes(file.size)}
          </AttachmentDescription>
        </AttachmentContent>
        <AttachmentActions>
          <AttachmentAction aria-label={image ? `Show ${file.name}` : `Download ${file.name}`} disabled={state === "loading"}
            onClick={() => void (image ? decrypt() : download())}>
            {state === "failed" ? <RotateCcw aria-hidden="true" /> : <Download aria-hidden="true" />}
          </AttachmentAction>
        </AttachmentActions>
      </Attachment>
    </div>
  );
}
