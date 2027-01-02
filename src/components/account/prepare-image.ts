// Runs in the browser only, to make a big picture small enough to send.
// It is a convenience. The server still checks the file's real bytes, size and dimensions.
const SEND_LIMIT = 900 * 1024, SIDE = 1024;

export interface Prepared { file?: File; note?: string; error?: string }
const blobOf = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((ok) => c.toBlob(ok, type, q));

/**
 * Small pictures are sent as they are. Larger ones are redrawn at up to 1024 pixels,
 * because the app's server-action request limit is 1 MB unless it is raised.
 */
export async function prepareAvatar(file: File): Promise<Prepared> {
  if (file.type && !/^image\/(png|jpeg|webp)$/.test(file.type)) return { error: "Use a PNG, JPEG or WebP picture." };
  if (file.size <= SEND_LIMIT) return { file };
  try {
    const bitmap = await createImageBitmap(file), scale = Math.min(1, SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
    for (const [type, ext] of [["image/webp", "webp"], ["image/jpeg", "jpg"]] as const) for (const q of [0.9, 0.75]) {
      const blob = await blobOf(canvas, type, q);
      if (blob && blob.type === type && blob.size <= SEND_LIMIT) return { file: new File([blob], `avatar.${ext}`, { type }), note: "This picture was large, so it was made smaller before sending." };
    }
    return { error: "That picture is too large to send. Choose a smaller one." };
  } catch { return { error: "That picture could not be read. Choose a PNG, JPEG or WebP file." }; }
}
