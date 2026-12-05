import { useEffect, useRef, useState, type ReactNode } from "react";
import { decode } from "blurhash";
import { cn } from "@/lib/utils";

const size = 32;

export function BlurhashCanvas({
  blurhash,
  className,
}: {
  blurhash: string;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    try {
      const pixels = decode(blurhash, size, size);
      const image = context.createImageData(size, size);
      image.data.set(pixels);
      context.putImageData(image, 0, 0);
    } catch {
      context.clearRect(0, 0, size, size);
    }
  }, [blurhash]);
  return (
    <canvas
      ref={canvas}
      width={size}
      height={size}
      aria-hidden="true"
      className={cn("size-full", className)}
    />
  );
}

export function BlurhashImage({
  src,
  alt,
  width,
  height,
  blurhash,
  maxHeight,
  className,
  onError,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  blurhash: string | null;
  maxHeight: number;
  className?: string;
  onError?: () => void;
}): ReactNode {
  const [loaded, setLoaded] = useState(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!loaded) return;
    const timer = window.setTimeout(() => setSettled(true), 400);
    return () => window.clearTimeout(timer);
  }, [loaded]);
  const ratio = width / height;
  const boxWidth = Math.min(width, maxHeight * ratio);
  return (
    <span
      className={cn("relative block max-w-full overflow-hidden", className)}
      style={{ aspectRatio: `${width} / ${height}`, width: `${boxWidth}px` }}
    >
      {blurhash && !settled && (
        <BlurhashCanvas
          blurhash={blurhash}
          className={cn(
            "absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none",
            loaded && "opacity-0",
          )}
        />
      )}
      <img
        ref={(element) => {
          if (element?.complete && element.naturalWidth > 0) setLoaded(true);
        }}
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={onError}
        className={cn(
          "absolute inset-0 size-full object-cover transition-opacity duration-300 motion-reduce:transition-none",
          !loaded && "opacity-0",
        )}
      />
    </span>
  );
}
