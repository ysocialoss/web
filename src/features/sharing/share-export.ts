export type ExportAction = "download" | "copy" | "share";

export function exportScale(previewWidth: number, targetWidth: number) {
  return previewWidth > 0 ? targetWidth / previewWidth : 1;
}

export function canCopyImages() {
  if (typeof ClipboardItem === "undefined" || typeof navigator.clipboard?.write !== "function") return false;
  return typeof ClipboardItem.supports !== "function" || ClipboardItem.supports("image/png");
}

export function canShareImages() {
  if (typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [new File([""], "check.png", { type: "image/png" })] });
}

export function isCancel(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

export function exportErrorMessage(error: unknown, action: ExportAction) {
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return action === "copy"
      ? "Your browser didn't allow copying the image. Download it instead."
      : "Your browser didn't allow sharing the image. Download it instead.";
  if (name === "DataError" || name === "NotSupportedError")
    return action === "copy"
      ? "Your browser can't copy images. Download it instead."
      : "Your browser can't share images. Download it instead.";
  return "The image couldn't be created. Try again, or pick another style.";
}
