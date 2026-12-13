import { useRef, useState, type CSSProperties } from "react";
import { Copy, Download, LoaderCircle, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast-manager";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Post } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ShareCard } from "./share-card";
import { carouselSlots, paletteName, shareFormats, shareStyles, type ShareFormatId } from "./share-card-styles";
import { canCopyImages, canShareImages, exportErrorMessage, exportScale, isCancel, type ExportAction } from "./share-export";

const swatch: Record<string, string> = {
  paper: "#fafaf7", ink: "#121212", mint: "#d9f7e4", forest: "#0d2818", daylight: "#ffffff", sunset: "#ff9f6e", ocean: "#2f7fd0",
  green: "#16db65", bone: "#ece7dc", cream: "#f2ede2", night: "#14181a", sage: "#b8cdb4", citrus: "#d8ff5b", grove: "#0f7a47",
  sunrise: "#ffc29a", lime: "#16db65", bubblegum: "#ff8cc6", sky: "#7cc0ff", day: "#ffffff", violet: "#8b5cf6",
};

const swipeDistance = 48;

async function render(card: HTMLElement, width: number) {
  const { domToBlob } = await import("modern-screenshot");
  await document.fonts.ready;
  await Promise.all([...card.querySelectorAll("img")].map((image) => image.decode().catch(() => undefined)));
  const blob = await domToBlob(card, { scale: exportScale(card.offsetWidth, width), type: "image/png" });
  if (!blob) throw new Error("The image could not be created.");
  return blob;
}

export function ShareImageDialog({ post, open, onOpenChange }: { post: Post; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [styleIndex, setStyleIndex] = useState(0);
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [format, setFormat] = useState<ShareFormatId>("portrait");
  const [stats, setStats] = useState(true);
  const [statsAvailable, setStatsAvailable] = useState(true);
  const [busy, setBusy] = useState<ExportAction | null>(null);
  const [copyable] = useState(canCopyImages);
  const [shareable] = useState(canShareImages);
  const preview = useRef<HTMLElement | null>(null);
  const swipe = useRef<{ x: number; moved: boolean } | null>(null);
  const [drag, setDrag] = useState(0);
  const style = shareStyles[styleIndex]!;
  const palette = style.palettes[Math.min(paletteIndex, style.palettes.length - 1)]!;
  const size = shareFormats.find(({ id }) => id === format)!;
  const fileName = `ysocial-${post.author.handle}-${style.id}.png`;

  function move(step: number) {
    setStyleIndex((index) => (index + step + shareStyles.length) % shareStyles.length);
    setPaletteIndex(0);
  }

  function image() {
    const card = preview.current;
    if (!card) return Promise.reject(new Error("The image could not be created."));
    return render(card, size.width);
  }

  function fail(error: unknown, action: ExportAction) {
    if (isCancel(error)) return;
    toast.add({ type: "error", title: action === "copy" ? "Couldn't copy the image" : action === "share" ? "Couldn't share the image" : "Couldn't save the image", description: exportErrorMessage(error, action), timeout: 8000 });
  }

  async function run(action: ExportAction, work: () => Promise<void>) {
    if (busy) return;
    setBusy(action);
    try {
      await work();
    } catch (error) {
      fail(error, action);
    } finally {
      setBusy(null);
    }
  }

  const download = () => run("download", async () => {
    const url = URL.createObjectURL(await image());
    Object.assign(document.createElement("a"), { href: url, download: fileName }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });

  const copy = () => {
    if (busy) return;
    const item = new ClipboardItem({ "image/png": image() });
    void run("copy", async () => {
      await navigator.clipboard.write([item]);
      toast.add({ type: "success", title: "Image copied" });
    });
  };

  const share = () => run("share", async () => {
    await navigator.share({ files: [new File([await image()], fileName, { type: "image/png" })] });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-x-hidden overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share as image</DialogTitle>
          <DialogDescription className="sr-only">Pick a style, then download or share the image.</DialogDescription>
        </DialogHeader>
        <div
          className="share-carousel relative -mx-4 touch-pan-y select-none overflow-hidden py-2 outline-none"
          data-dragging={drag !== 0 ? "" : undefined}
          tabIndex={0}
          aria-roledescription="carousel"
          aria-label="Style preview"
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") move(-1);
            if (event.key === "ArrowRight") move(1);
          }}
          onPointerDown={(event) => {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            swipe.current = { x: event.clientX, moved: false };
          }}
          onPointerMove={(event) => {
            const start = swipe.current;
            if (!start) return;
            const distance = event.clientX - start.x;
            if (!start.moved && Math.abs(distance) < 6) return;
            if (!start.moved) event.currentTarget.setPointerCapture(event.pointerId);
            start.moved = true;
            setDrag(distance);
          }}
          onPointerUp={(event) => {
            const start = swipe.current;
            swipe.current = null;
            setDrag(0);
            if (!start?.moved) return;
            const distance = event.clientX - start.x;
            if (Math.abs(distance) >= swipeDistance) move(distance < 0 ? 1 : -1);
          }}
          onPointerCancel={() => { swipe.current = null; setDrag(0); }}
        >
          <div className="relative mx-auto" style={{ width: `min(62%, calc(50dvh * ${size.width / size.height}))`, aspectRatio: `${size.width} / ${size.height}` }}>
            {carouselSlots(styleIndex, shareStyles.length).map(({ index, offset }) => {
              const entry = shareStyles[index]!;
              const center = offset === 0;
              return (
                <div
                  key={entry.id}
                  className="share-slot absolute inset-0"
                  data-offset={offset}
                  style={{ "--slot-offset": offset, "--slot-drag": `${drag}px` } as CSSProperties}
                  onClick={center ? undefined : () => move(offset)}
                  aria-hidden={!center}
                >
                  <div className="overflow-hidden rounded-xl shadow-sm" inert={!center}>
                    <ShareCard
                      ref={center ? preview : undefined}
                      post={post}
                      style={entry.id}
                      palette={center ? palette : entry.palettes[0]!}
                      format={format}
                      stats={stats}
                      onStatsAvailable={center ? setStatsAvailable : undefined}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Style">
          {shareStyles.map((entry, index) => (
            <button key={entry.id} type="button" aria-pressed={index === styleIndex}
              onClick={() => { setStyleIndex(index); setPaletteIndex(0); }}
              className={cn("rounded-full px-3 py-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring", index === styleIndex ? "bg-foreground text-background" : "bg-muted text-foreground hover:bg-muted/70")}>
              {entry.name}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex gap-2" role="group" aria-label="Colors">
            {style.palettes.map((entry, index) => (
              <Tooltip key={entry}>
                <TooltipTrigger
                  render={
                    <button type="button" aria-label={paletteName(entry)} aria-pressed={entry === palette} onClick={() => setPaletteIndex(index)}
                      style={{ background: swatch[entry] }}
                      className={cn("size-7 rounded-full outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring", entry === palette ? "ring-2 ring-foreground" : "ring-1 ring-border")} />
                  }
                />
                <TooltipContent>{paletteName(entry)}</TooltipContent>
              </Tooltip>
            ))}
          </div>
          <div className="flex gap-1" role="group" aria-label="Format">
            {shareFormats.map((entry) => (
              <button key={entry.id} type="button" aria-pressed={entry.id === format} onClick={() => setFormat(entry.id)}
                className={cn("rounded-md px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", entry.id === format ? "bg-muted font-semibold" : "text-muted-foreground hover:text-foreground")}>
                {entry.name}
              </button>
            ))}
          </div>
        </div>
        {statsAvailable && (
          <label className="flex items-center justify-between gap-3 text-sm">
            Show likes and replies
            <Switch checked={stats} onCheckedChange={setStats} />
          </label>
        )}
        <div className="flex gap-2">
          <Button type="button" className="flex-1" disabled={!!busy} onClick={() => void download()}>
            {busy === "download" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Download />}Download
          </Button>
          {copyable && (
            <Button type="button" variant="outline" disabled={!!busy} onClick={copy}>
              {busy === "copy" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Copy />}Copy
            </Button>
          )}
          {shareable && (
            <Button type="button" variant="outline" disabled={!!busy} onClick={() => void share()}>
              {busy === "share" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Share2 />}Share
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
