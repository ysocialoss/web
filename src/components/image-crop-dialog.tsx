import { useRef, useState } from "react";
import { exportCrop } from "@zriz/core/dom";
import { useZoom, type Cropper as CropperApi } from "@zriz/react";
import * as Cropper from "@zriz/react/cropper";
import "@zriz/react/styles.css";
import { Check, FlipHorizontal, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type AspectChoice = "original" | "free" | number;

const aspects: { label: string; value: AspectChoice }[] = [
  { label: "Original", value: "original" },
  { label: "Free", value: "free" },
  { label: "1:1", value: 1 },
  { label: "4:5", value: 4 / 5 },
  { label: "16:9", value: 16 / 9 },
];

function ZoomSlider() {
  const zoom = useZoom();
  return (
    <label className="flex items-center gap-3 text-sm">
      Zoom
      <input
        className="min-w-0 flex-1 accent-primary"
        type="range"
        min={zoom.min}
        max={zoom.max}
        step={0.01}
        value={zoom.value}
        onChange={(event) => zoom.onValueChange(event.target.valueAsNumber)}
        onPointerUp={zoom.onValueCommitted}
        onPointerCancel={zoom.onValueCommitted}
        onKeyUp={zoom.onValueCommitted}
      />
    </label>
  );
}

function exportType(type: string) {
  if (type === "image/png" || type === "image/webp") return type;
  return "image/jpeg";
}

function CropBody({
  file,
  onCancel,
  onConfirm,
  allowOriginal,
  confirmLabel,
}: {
  file: File;
  allowOriginal: boolean;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  const [aspect, setAspect] = useState<AspectChoice>("original");
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const actions = useRef<CropperApi>(null);

  async function crop() {
    if (!actions.current || saving) return;
    setSaving(true);
    setError("");
    try {
      const type = exportType(file.type);
      const { blob } = await exportCrop(actions.current, {
        type,
        quality: 0.92,
      });
      const extension = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
      const stem = file.name.replace(/\.[^./\\]*$/, "") || "image";
      onConfirm(
        new File([blob], `${stem}.${extension}`, {
          type: blob.type || type,
          lastModified: Date.now(),
        }),
      );
    } catch {
      setError("This image could not be cropped. Add the original instead.");
      setSaving(false);
    }
  }

  return (
    <>
      <Cropper.Root
        src={file}
        actionsRef={actions}
        svg={false}
        aspect={aspect}
        maxZoom={4}
        disabled={saving}
        onLoad={() => setStatus("ready")}
        onError={() => setStatus("failed")}
        className="grid gap-3"
      >
        <Cropper.Viewport
          wheel="zoom"
          className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted"
        >
          <Cropper.Image />
          <Cropper.Mask />
          <Cropper.Area
            aria-label="Image crop area"
            className="after:outline-transparent focus-visible:after:outline-foreground"
          />
        </Cropper.Viewport>
        <div
          role="group"
          aria-label="Crop shape"
          className="flex flex-wrap items-center gap-1"
        >
          {aspects.map((choice) => (
            <button
              key={choice.label}
              type="button"
              aria-pressed={aspect === choice.value}
              disabled={saving}
              onClick={() => setAspect(choice.value)}
              className={cn(
                "h-8 rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                aspect === choice.value
                  ? "bg-foreground text-background"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {choice.label}
            </button>
          ))}
          <span className="ml-auto flex items-center gap-1">
            <Cropper.Rotate
              render={<Button variant="ghost" size="icon-sm" />}
              aria-label="Rotate image left"
            >
              <RotateCcw aria-hidden="true" />
            </Cropper.Rotate>
            <Cropper.Flip
              render={<Button variant="ghost" size="icon-sm" />}
              aria-label="Flip image horizontally"
            >
              <FlipHorizontal aria-hidden="true" />
            </Cropper.Flip>
          </span>
        </div>
        <ZoomSlider />
      </Cropper.Root>
      {status === "loading" && <p role="status" className="text-sm">Loading image…</p>}
      {status === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          This image could not open for cropping. You can still add the original.
        </p>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter className="gap-2 sm:justify-between">
        <Button variant="ghost" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <span className="flex flex-col-reverse gap-2 sm:flex-row">
          {allowOriginal && (
            <Button variant="outline" disabled={saving} onClick={() => onConfirm(file)}>
              Use original
            </Button>
          )}
          <Button disabled={status !== "ready" || saving} onClick={() => void crop()}>
            <Check aria-hidden="true" />
            {saving ? "Cropping…" : confirmLabel}
          </Button>
        </span>
      </DialogFooter>
    </>
  );
}

export function ImageCropDialog({
  file,
  onCancel,
  onConfirm,
  allowOriginal = true,
  confirmLabel = "Crop and add",
}: {
  file: File | null;
  allowOriginal?: boolean;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  return (
    <Dialog
      open={file !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Crop image</DialogTitle>
          <DialogDescription className="sr-only">
            Drag and zoom to choose the part of the image to add, or add the original.
          </DialogDescription>
        </DialogHeader>
        {file && (
          <CropBody
            key={`${file.name}:${file.size}:${file.lastModified}`}
            file={file}
            onCancel={onCancel}
            onConfirm={onConfirm}
            allowOriginal={allowOriginal}
            confirmLabel={confirmLabel}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
