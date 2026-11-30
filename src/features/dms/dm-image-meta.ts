import { encode } from "blurhash";

export type ImageMeta = { width: number; height: number; blurhash: string };

const sample = 32;

export async function describeImage(file: Blob): Promise<ImageMeta | null> {
  if (typeof createImageBitmap === "undefined") return null;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
      const { width, height } = bitmap;
      if (!width || !height) return null;
      const scale = Math.min(1, sample / Math.max(width, height));
      const columns = Math.max(1, Math.round(width * scale));
      const rows = Math.max(1, Math.round(height * scale));
      const canvas = typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(columns, rows)
        : Object.assign(document.createElement("canvas"), { width: columns, height: rows });
      const context = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
      if (!context) return null;
      context.drawImage(bitmap, 0, 0, columns, rows);
      const pixels = context.getImageData(0, 0, columns, rows).data;
      const wide = width >= height;
      return { width, height, blurhash: encode(pixels, columns, rows, wide ? 4 : 3, wide ? 3 : 4) };
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}
