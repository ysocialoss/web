import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, LoaderCircle, X } from "lucide-react";
import { BlurhashImage } from "@/components/blurhash-image";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { clearDraft, loadDraft, saveDraft, type DraftImage, type DraftValues } from "./entry-draft";
import {
  eventErrorMessage,
  eventImageUrl,
  eventsApi,
  type EntryData,
  type EventField,
  type OwnSubmission,
} from "./events-api";
import { MarkdownEditor } from "./markdown-editor";

const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxImageBytes = 8 * 1024 * 1024;
const urlPattern = /^https?:\/\/\S+$/i;

function fromSubmission(fields: EventField[], source: OwnSubmission | null) {
  const values: DraftValues = source ? { ...source.data } : {};
  const images: Record<string, DraftImage> = {};
  if (source)
    for (const field of fields) {
      const id = source.data[field.key];
      const image = field.type === "image" && typeof id === "string" ? source.images.find((item) => item.id === id) : null;
      if (image) images[field.key] = { image, uploadedAt: null };
    }
  return { values, images };
}

export function SubmissionForm({
  slug,
  fields,
  submission,
  onSaved,
  onCancel,
}: {
  slug: string;
  fields: EventField[];
  submission: OwnSubmission | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const target = submission?.id ?? "new";
  const [start] = useState(() => {
    const draft = loadDraft(slug, target);
    return { draft, ...(draft ?? fromSubmission(fields, submission)) };
  });
  const [values, setValues] = useState<DraftValues>(start.values);
  const [images, setImages] = useState<Record<string, DraftImage>>(start.images);
  const [restored, setRestored] = useState(start.draft !== null);
  const [dirty, setDirty] = useState(start.draft !== null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [saving, setSaving] = useState(false);
  const staged = useRef(new Set(Object.values(start.images).filter((item) => item.uploadedAt !== null).map((item) => item.image.id)));
  const uploadController = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      uploadController.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (dirty) saveDraft(slug, target, { values, images });
  }, [dirty, values, images, slug, target]);

  function set(key: string, value: string | boolean) {
    setDirty(true);
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function upload(field: EventField, file: File) {
    if (!imageTypes.has(file.type)) {
      setErrors((current) => ({ ...current, [field.key]: "Choose a JPEG, PNG or WebP image." }));
      return;
    }
    if (file.size > maxImageBytes) {
      setErrors((current) => ({ ...current, [field.key]: "Choose an image no larger than 8 MB." }));
      return;
    }
    uploadController.current?.abort();
    const controller = new AbortController();
    uploadController.current = controller;
    setUploading(field.key);
    try {
      const image = await eventsApi.uploadImage(slug, file, AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]));
      staged.current.add(image.id);
      setImages((current) => ({ ...current, [field.key]: { image, uploadedAt: Date.now() } }));
      set(field.key, image.id);
    } catch (error) {
      if (!controller.signal.aborted) setErrors((current) => ({ ...current, [field.key]: eventErrorMessage(error) }));
    } finally {
      setUploading((current) => (current === field.key ? null : current));
    }
  }

  function dropImage(field: EventField) {
    const entry = images[field.key];
    setImages((current) => {
      const next = { ...current };
      delete next[field.key];
      return next;
    });
    set(field.key, "");
    if (entry && staged.current.delete(entry.image.id)) void eventsApi.discardImage(slug, entry.image.id).catch(() => {});
  }

  function discardDraft() {
    for (const id of staged.current) void eventsApi.discardImage(slug, id).catch(() => {});
    staged.current.clear();
    clearDraft(slug, target);
    const fresh = fromSubmission(fields, submission);
    setValues(fresh.values);
    setImages(fresh.images);
    setErrors({});
    setFailure("");
    setRestored(false);
    setDirty(false);
  }

  function validate() {
    const found: Record<string, string> = {};
    for (const field of fields) {
      const value = values[field.key];
      const text = typeof value === "string" ? value.trim() : "";
      if (field.type === "checkbox") {
        if (field.required && value !== true) found[field.key] = "This needs to be checked.";
      } else if (field.required && !text) {
        found[field.key] = field.type === "image" ? "Add an image." : "This is required.";
      } else if (field.type === "url" && text && !urlPattern.test(text)) {
        found[field.key] = "Enter a link starting with http:// or https://.";
      } else if (field.type === "select" && text && !field.choices?.includes(text)) {
        found[field.key] = "Choose one of the options.";
      }
    }
    return found;
  }

  async function submit() {
    const found = validate();
    setErrors(found);
    setFailure("");
    if (Object.keys(found).length) return;
    const data: EntryData = {};
    for (const field of fields) {
      const value = values[field.key];
      if (field.type === "checkbox") data[field.key] = value === true;
      else if (typeof value === "string" && value.trim()) data[field.key] = value.trim();
    }
    setSaving(true);
    try {
      if (submission) await eventsApi.update(slug, submission.id, data);
      else await eventsApi.submit(slug, data);
      staged.current.clear();
      clearDraft(slug, target);
      onSaved();
    } catch (error) {
      setFailure(eventErrorMessage(error));
      setSaving(false);
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
        {fields.map((field) => {
          const id = `field-${field.key}`;
          const error = errors[field.key];
          const hint = `${id}-hint`;
          const value = values[field.key];
          const text = typeof value === "string" ? value : "";
          const half = field.type === "select" || field.type === "checkbox";
          const entry = images[field.key];
          return (
            <div key={field.key} className={cn("flex flex-col gap-2", !half && "sm:col-span-2")}>
              <label htmlFor={id} className="text-base font-semibold">
                {field.label}
                {!field.required && <span className="ml-2 text-sm font-normal text-muted-foreground">Optional</span>}
              </label>
              {field.help && (
                <p id={hint} className="text-sm text-muted-foreground">
                  {field.help}
                </p>
              )}
              {field.type === "text" && (
                <Input
                  id={id}
                  value={text}
                  maxLength={field.maxLength ?? 200}
                  className="h-11 text-base"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={field.help ? hint : undefined}
                  onChange={(event) => set(field.key, event.currentTarget.value)}
                />
              )}
              {field.type === "url" && (
                <Input
                  id={id}
                  type="url"
                  inputMode="url"
                  placeholder="https://"
                  value={text}
                  maxLength={field.maxLength ?? 500}
                  className="h-11 text-base"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={field.help ? hint : undefined}
                  onChange={(event) => set(field.key, event.currentTarget.value)}
                />
              )}
              {field.type === "longtext" && (
                <MarkdownEditor
                  id={id}
                  value={text}
                  maxLength={field.maxLength ?? 4000}
                  rows={8}
                  invalid={Boolean(error)}
                  describedBy={field.help ? hint : undefined}
                  onChange={(next) => set(field.key, next)}
                />
              )}
              {field.type === "select" && (
                <NativeSelect
                  id={id}
                  className="w-full"
                  value={text}
                  aria-invalid={error ? true : undefined}
                  onChange={(event) => set(field.key, event.currentTarget.value)}
                >
                  <NativeSelectOption value="">Choose...</NativeSelectOption>
                  {field.choices?.map((choice) => (
                    <NativeSelectOption key={choice} value={choice}>
                      {choice}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
              {field.type === "checkbox" && (
                <label className="flex h-11 items-center gap-3 text-base">
                  <Checkbox id={id} checked={value === true} onCheckedChange={(checked) => set(field.key, checked)} />
                  Yes
                </label>
              )}
              {field.type === "image" &&
                (entry ? (
                  <div className="relative w-fit max-w-full">
                    <BlurhashImage
                      src={eventImageUrl(slug, entry.image.id)}
                      alt={field.label}
                      width={entry.image.width}
                      height={entry.image.height}
                      blurhash={entry.image.blurhash}
                      maxHeight={360}
                      className="rounded-2xl"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-sm"
                      aria-label={`Remove ${field.label}`}
                      className="absolute top-2 right-2 rounded-full"
                      onClick={() => dropImage(field)}
                    >
                      <X />
                    </Button>
                  </div>
                ) : (
                  <label
                    htmlFor={id}
                    className="flex h-44 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl bg-foreground/[0.06] text-base font-medium transition-colors hover:bg-foreground/[0.1] has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
                  >
                    {uploading === field.key ? (
                      <LoaderCircle className="size-7 animate-spin" aria-hidden="true" />
                    ) : (
                      <ImagePlus className="size-7" aria-hidden="true" />
                    )}
                    {uploading === field.key ? "Uploading..." : "Choose an image"}
                    <span className="text-sm font-normal text-muted-foreground">JPEG, PNG or WebP up to 8 MB</span>
                    <input
                      id={id}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={uploading !== null}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) void upload(field, file);
                      }}
                    />
                  </label>
                ))}
              {error && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {failure && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {failure}
        </p>
      )}

      <div className="sticky -bottom-6 z-10 -mx-6 -mb-6 flex flex-wrap items-center justify-between gap-3 bg-popover/90 px-6 py-4 backdrop-blur-md sm:-bottom-8 sm:-mx-8 sm:-mb-8 sm:px-8">
        <div className="flex items-center gap-3 text-sm text-muted-foreground" role="status">
          {dirty && (
            <>
              <Check className="size-4 text-primary" aria-hidden="true" />
              <span>{restored ? "Draft restored and saved on this device" : "Draft saved on this device"}</span>
              <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={discardDraft} disabled={saving}>
                Discard
              </Button>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" size="lg" onClick={onCancel} disabled={saving}>
            Close
          </Button>
          <Button type="submit" size="lg" className="rounded-full px-6" disabled={saving || uploading !== null}>
            {saving ? "Sending..." : submission ? "Save changes" : "Send entry"}
          </Button>
        </div>
      </div>
    </form>
  );
}
