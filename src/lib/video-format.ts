// Shared browser/server video limits. Keep storage bucket restrictions in sync.
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;
export const RECORDING_SECONDS = 90;

export function videoMime(type: string, filename = ""): string | null {
  const base = type.split(";")[0].trim().toLowerCase();
  if (VIDEO_TYPES.some(allowed => allowed === base)) return base;
  // Some mobile file pickers omit the MIME type.
  if (base && base !== "application/octet-stream") return null;
  const extension = filename.toLowerCase().split(".").pop();
  return extension === "mp4" ? "video/mp4" : extension === "mov" ? "video/quicktime" :
    extension === "webm" ? "video/webm" : null;
}

export function recordingMime(supported: (mime: string) => boolean): string | undefined {
  return ["video/mp4", "video/webm;codecs=vp8,opus", "video/webm"].find(supported);
}
