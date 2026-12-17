// Browser-only: shrink a photo before upload. A 4-10 MB phone photo becomes
// roughly 300-600 KB, which uploads and is processed by the AI much faster,
// while keeping enough detail to tell similar foods apart and read labels.

const MAX_SIDE = 1536;
const QUALITY = 0.88;

export async function resizeImage(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  // createImageBitmap applies the photo's EXIF rotation, so phone photos stay upright.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the image.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const dataUrl = canvas.toDataURL("image/jpeg", QUALITY);
  return { base64: dataUrl.slice(dataUrl.indexOf(",") + 1), mimeType: "image/jpeg", previewUrl: dataUrl };
}
