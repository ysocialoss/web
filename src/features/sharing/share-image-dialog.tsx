import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Download, LoaderCircle, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast-manager";
import { errorMessage, type Post } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ShareCard } from "./share-card";
import { shareFormats, shareStyles, type ShareFormatId } from "./share-card-styles";

type Action = "download" | "copy" | "share";

const swatch: Record<string, string> = {
  paper: "#fafaf7", ink: "#121212", mint: "#d9f7e4", forest: "#0d2818", daylight: "#ffffff", sunset: "#ff9f6e", ocean: "#2f7fd0",
  green: "#16db65", bone: "#ece7dc", cream: "#f2ede2", night: "#14181a", sage: "#b8cdb4", citrus: "#d8ff5b", grove: "#0f7a47",
  sunrise: "#ffc29a", lime: "#16db65", bubblegum: "#ff8cc6", sky: "#7cc0ff", day: "#ffffff", violet: "#8b5cf6",
};

async function render(card: HTMLElement, width: number, height: number) {
  const { domToBlob } = await import("modern-screenshot");
  await document.fonts.ready;
  await Promise.all([...card.querySelectorAll("img")].map((image) => image.decode().catch(() => undefined)));
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const blob = await domToBlob(card, { width, height, type: "image/png", scale: 1 });
  if (!blob) throw new Error("The image could not be created.");
  return blob;
}

export function ShareImageDialog({ post, open, onOpenChange }: { post: Post; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [styleIndex, setStyleIndex] = useState(0);
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [format, setFormat] = useState<ShareFormatId>("portrait");
  const [stats, setStats] = useState(true);
  const [busy, setBusy] = useState<Action | null>(null);
  const exportCard = useRef<HTMLElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const style = shareStyles[styleIndex]!;
  const palette = style.palettes[Math.min(paletteIndex, style.palettes.length - 1)]!;
  const size = shareFormats.find(({ id }) => id === format)!;
  const canShareFiles = typeof navigator.canShare === "function";

  function move(step: number) {
    setStyleIndex((index) => (index + step + shareStyles.length) % shareStyles.length);
    setPaletteIndex(0);
  }

  async function run(action: Action) {
    if (busy) return;
    setBusy(action);
    setExporting(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 60));
      const card = exportCard.current;
      if (!card) throw new Error("The image could not be created.");
      const blob = await render(card, size.width, size.height);
      const name = `ysocial-${post.author.handle}-${style.id}.png`;
      if (action === "copy") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        toast.add({ type: "success", title: "Image copied" });
      } else if (action === "share") {
        const file = new File([blob], name, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
        else throw new Error("Sharing images isn't supported here. Download it instead.");
      } else {
        const url = URL.createObjectURL(blob);
        const link = Object.assign(document.createElement("a"), { href: url, download: name });
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        toast.add({ type: "error", title: "Couldn't create the image", description: errorMessage(error), timeout: 8000 });
    } finally {
      setExporting(false);
      setBusy(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share as image</DialogTitle>
          <DialogDescription className="sr-only">Pick a style, then download or share the image.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="icon" aria-label="Previous style" onClick={() => move(-1)}><ChevronLeft /></Button>
          <div className="mx-auto flex min-w-0 flex-1 justify-center">
            <div className="w-full" style={{ maxWidth: `min(100%, calc(50dvh * ${size.width / size.height}))` }}>
              <div className="overflow-hidden rounded-xl shadow-sm">
                <ShareCard post={post} style={style.id} palette={palette} format={format} stats={stats} />
              </div>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Next style" onClick={() => move(1)}><ChevronRight /></Button>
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
              <button key={entry} type="button" aria-label={entry} aria-pressed={entry === palette} onClick={() => setPaletteIndex(index)}
                style={{ background: swatch[entry] }}
                className={cn("size-7 rounded-full outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring", entry === palette ? "ring-2 ring-foreground" : "ring-1 ring-border")} />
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
        <label className="flex items-center justify-between gap-3 text-sm">
          Show likes and replies
          <Switch checked={stats} onCheckedChange={setStats} />
        </label>
        <div className="flex gap-2">
          <Button type="button" className="flex-1" disabled={!!busy} onClick={() => void run("download")}>
            {busy === "download" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Download />}Download
          </Button>
          <Button type="button" variant="outline" disabled={!!busy} onClick={() => void run("copy")}>
            {busy === "copy" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Copy />}Copy
          </Button>
          {canShareFiles && (
            <Button type="button" variant="outline" size="icon" aria-label="Share" disabled={!!busy} onClick={() => void run("share")}>
              {busy === "share" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Share2 />}
            </Button>
          )}
        </div>
        {exporting && (
          <div aria-hidden="true" className="pointer-events-none fixed top-0 left-[-20000px]" style={{ width: size.width }}>
            <ShareCard ref={exportCard} post={post} style={style.id} palette={palette} format={format} stats={stats} fitKey="export" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
