import type { PostImageMeta } from "./api";

const known = new Map<string, PostImageMeta>();

export function rememberImageMeta(images: PostImageMeta[]) {
  for (const image of images) known.set(image.id, image);
}

export function imageMetaFor(id: string) {
  return known.get(id);
}
