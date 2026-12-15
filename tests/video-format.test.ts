import { describe, expect, it } from "vitest";
import { recordingMime, videoMime, VIDEO_MAX_BYTES, RECORDING_SECONDS } from "@/lib/video-format";

describe("video recording formats", () => {
  it("normalizes MediaRecorder codec MIME parameters", () => {
    expect(videoMime("video/webm;codecs=vp8,opus")).toBe("video/webm");
    expect(videoMime("video/mp4;codecs=avc1.42001e,mp4a.40.2")).toBe("video/mp4");
  });
  it("accepts mobile picker files with missing MIME, rejecting unsupported extensions and explicit nonvideo MIME types", () => {
    expect(videoMime("", "clip.MOV")).toBe("video/quicktime");
    expect(videoMime("application/octet-stream", "clip.mp4")).toBe("video/mp4");
    expect(videoMime("", "clip.pdf")).toBeNull();
    expect(videoMime("text/html", "clip.mp4")).toBeNull();
    expect(videoMime("video/avi", "clip.avi")).toBeNull();
  });
  it("selects MP4 when available, otherwise WebM or browser default", () => {
    expect(recordingMime(() => true)).toBe("video/mp4");
    expect(recordingMime(t => t.startsWith("video/webm"))).toBe("video/webm;codecs=vp8,opus");
    expect(recordingMime(() => false)).toBeUndefined();
    expect(VIDEO_MAX_BYTES).toBe(50 * 1024 * 1024);
    expect(RECORDING_SECONDS).toBe(90);
  });
});
