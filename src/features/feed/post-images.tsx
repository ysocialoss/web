import { useState } from "react";
import { postImageUrl, type PostImageMeta } from "@/lib/api";
import { imageMetaFor } from "@/lib/post-image-meta";
import { BlurhashImage } from "@/components/blurhash-image";
import { cn } from "@/lib/utils";
import { ImageViewer } from "./image-viewer";

export function PostImages({
  ids,
  images: metadata,
  compact = false,
}: {
  ids: string[];
  images?: PostImageMeta[];
  compact?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (!ids.length) return null;
  const images = ids.map((id, index) => ({
    id,
    src: postImageUrl(id),
    alt: ids.length === 1 ? "Attached image" : `Attached image ${index + 1}`,
    meta: metadata?.find((entry) => entry.id === id) ?? imageMetaFor(id),
  }));
  const maxHeight = compact ? 160 : 384;
  return (
    <>
      <span className={cn("pointer-events-auto mt-2 grid max-w-xl gap-2", ids.length > 1 ? "grid-cols-2" : "grid-cols-[minmax(0,1fr)]")}>
        {images.map((image, index) => (
          <button
            key={image.src}
            type="button"
            aria-label={`Open ${image.alt.toLowerCase()}`}
            data-track="media"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setOpen(index);
            }}
            style={image.meta?.width && image.meta.height ? { width: Math.min(image.meta.width, maxHeight * image.meta.width / image.meta.height) } : undefined}
            className="block w-fit min-w-0 max-w-full cursor-zoom-in rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {image.meta?.width && image.meta.height ? (
              <BlurhashImage
                src={image.src}
                alt={image.alt}
                width={image.meta.width}
                height={image.meta.height}
                blurhash={image.meta.blurhash}
                maxHeight={maxHeight}
                className="rounded-xl"
              />
            ) : (
              <img src={image.src} alt={image.alt}
                loading="lazy" decoding="async"
                className={cn("w-auto max-w-full rounded-xl object-contain", compact ? "max-h-40" : "max-h-96")} />
            )}
          </button>
        ))}
      </span>
      <ImageViewer images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />
    </>
  );
}
