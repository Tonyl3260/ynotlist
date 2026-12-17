const TARGET_MAX_BYTES = 100 * 1024;
const QUALITY_STEPS = [0.9, 0.75, 0.6, 0.45, 0.3];

interface CompressedImage {
  dataUrl: string;
  mimeType: "image/webp" | "image/jpeg";
  sizeBytes: number;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function loadBitmap(source: Blob): Promise<ImageBitmap> {
  return createImageBitmap(source, { imageOrientation: "from-image" });
}

/**
 * Tries each quality step for a given mime type, returning the smallest blob
 * at or under TARGET_MAX_BYTES, or the smallest one achieved if none hit target.
 */
async function encodeWithFallback(
  canvas: HTMLCanvasElement,
  type: string
): Promise<Blob | null> {
  let smallest: Blob | null = null;
  for (const quality of QUALITY_STEPS) {
    const blob = await canvasToBlob(canvas, type, quality);
    if (!blob) continue;
    if (!smallest || blob.size < smallest.size) smallest = blob;
    if (blob.size <= TARGET_MAX_BYTES) return blob;
  }
  return smallest;
}

const AVATAR_SIZE = 256;

/** A profile picture: the middle square of the image, small enough to store with the profile. */
export async function compressAvatar(source: Blob): Promise<string> {
  const bitmap = await loadBitmap(source);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE,
    AVATAR_SIZE
  );
  bitmap.close();
  return (await encodeCanvas(canvas)).dataUrl;
}

/**
 * Encodes as WebP, or as JPEG if the browser can't. Safari has returned a PNG
 * when asked for WebP, so this checks the type it got.
 */
async function encodeCanvas(canvas: HTMLCanvasElement): Promise<CompressedImage> {
  let blob = await encodeWithFallback(canvas, "image/webp");
  let mimeType: "image/webp" | "image/jpeg" = "image/webp";

  if (!blob || blob.type !== "image/webp") {
    blob = await encodeWithFallback(canvas, "image/jpeg");
    mimeType = "image/jpeg";
  }

  if (!blob) {
    throw new Error("Failed to encode image");
  }

  const dataUrl = await blobToDataUrl(blob);
  return { dataUrl, mimeType, sizeBytes: blob.size };
}
