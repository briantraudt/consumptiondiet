"use client";

import { useEffect, useRef, useState } from "react";
import { RECORDING_SECONDS, VIDEO_MAX_BYTES, recordingMime, videoMime } from "@/lib/video-format";

type Phase = "idle" | "requesting" | "camera" | "recording" | "finishing" | "preview" | "uploading";
const primary = "min-h-12 rounded-sm bg-[#2f7d24] px-5 font-semibold text-white disabled:opacity-50";
const secondary = "min-h-12 rounded-sm border border-white/30 px-4 text-sm font-semibold disabled:opacity-50";

export function PrivateVideoUpload({ onUploaded, onBusy, disabled = false }: {
  onUploaded: (path: string) => void;
  onBusy: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [preview, setPreview] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const url = useRef("");
  const session = useRef(0);
  const live = useRef<HTMLVideoElement>(null);
  const nativeInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadController = useRef<AbortController | null>(null);

  function stopMedia() {
    if (interval.current !== null) clearInterval(interval.current);
    interval.current = null;
    if (recorder.current?.state === "recording") {
      recorder.current.ondataavailable = null;
      recorder.current.onstop = null;
      recorder.current.stop();
    }
    recorder.current = null;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  }

  useEffect(() => {
    return () => {
      session.current += 1;
      uploadController.current?.abort();
      stopMedia();
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, []);

  useEffect(() => {
    if ((phase === "camera" || phase === "recording") && live.current && stream.current) {
      if (live.current.srcObject !== stream.current) live.current.srcObject = stream.current;
      void live.current.play().catch(() => {});
    }
  }, [phase]);

  function clearPreview() {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = "";
    setPreview("");
    setFile(null);
  }

  function cancel() {
    session.current += 1;
    stopMedia();
    clearPreview();
    setPhase("idle");
    setMessage("");
    onBusy(false);
  }

  function stage(chosen: File) {
    clearPreview();
    const type = videoMime(chosen.type, chosen.name);
    if (!type || chosen.size < 1 || chosen.size > VIDEO_MAX_BYTES) {
      setPhase("idle");
      onBusy(false);
      setMessage("Choose an MP4, MOV or WebM video up to 50 MB.");
      return;
    }
    const normalized = type === chosen.type ? chosen : new File([chosen], chosen.name, { type });
    url.current = URL.createObjectURL(normalized);
    setFile(normalized);
    setPreview(url.current);
    setPhase("preview");
    setMessage("");
    onBusy(true);
  }

  async function openCamera() {
    setMessage("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      nativeInput.current?.click();
      return;
    }
    const id = ++session.current;
    setPhase("requesting");
    onBusy(true);
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: true, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (id !== session.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      setPhase("camera");
    } catch {
      if (id !== session.current) return;
      setPhase("idle");
      onBusy(false);
      setMessage("Camera or microphone unavailable. Check your browser permissions, use your device camera, or upload a file.");
    }
  }

  function finishRecording() {
    if (recorder.current?.state !== "recording") return;
    if (interval.current !== null) clearInterval(interval.current);
    interval.current = null;
    setPhase("finishing");
    recorder.current.stop();
  }

  function startRecording() {
    if (!stream.current) return;
    const id = session.current;
    try {
      const mimeType = recordingMime(type => MediaRecorder.isTypeSupported(type));
      const recording = new MediaRecorder(stream.current, {
        ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 1_500_000, audioBitsPerSecond: 96_000,
      });
      recorder.current = recording;
      const chunks: Blob[] = [];
      let size = 0;
      let tooLarge = false;
      recording.ondataavailable = event => {
        if (id !== session.current || !event.data.size) return;
        size += event.data.size;
        if (size > VIDEO_MAX_BYTES) { tooLarge = true; finishRecording(); return; }
        chunks.push(event.data);
      };
      recording.onerror = () => {
        if (id !== session.current) return;
        cancel();
        setMessage("Recording interrupted. Try again or upload a video.");
      };
      recording.onstop = () => {
        if (id !== session.current) return;
        const type = videoMime(recording.mimeType || chunks[0]?.type || "");
        stopMedia();
        if (tooLarge || !type || !chunks.length) {
          setPhase("idle");
          onBusy(false);
          setMessage("Could not save this recording. Try a shorter video or use your device camera.");
          return;
        }
        stage(new File(chunks, type === "video/mp4" ? "recording.mp4" : "recording.webm", { type }));
      };
      recording.start(1000);
      const started = performance.now();
      setSeconds(0);
      setPhase("recording");
      interval.current = setInterval(() => {
        const elapsed = Math.floor((performance.now() - started) / 1000);
        setSeconds(Math.min(elapsed, RECORDING_SECONDS));
        if (elapsed >= RECORDING_SECONDS) finishRecording();
      }, 250);
    } catch {
      cancel();
      setMessage("This browser couldn't start recording. Try your device camera or upload a video.");
    }
  }

  async function upload() {
    if (!file || phase !== "preview") return;
    const id = session.current;
    const controller = new AbortController();
    uploadController.current = controller;
    setPhase("uploading");
    setMessage("");
    try {
      const prep = await fetch("/api/admin/founder/video", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: file.type, size: file.size }), signal: controller.signal,
      });
      const result = await prep.json() as { url?: string; path?: string; message?: string };
      if (!prep.ok || !result.url || !result.path) throw new Error(result.message ?? "Upload unavailable.");
      const body = new FormData();
      body.append("cacheControl", "0");
      body.append("", file);
      const response = await fetch(result.url, { method: "PUT", headers: { "x-upsert": "false" }, body, signal: controller.signal });
      if (!response.ok) throw new Error("Upload failed. Please try again.");
      if (id !== session.current) return;
      onUploaded(result.path);
      clearPreview();
      setPhase("idle");
      setMessage("Video attached. Save or send your message below.");
      onBusy(false);
    } catch (error) {
      if (id !== session.current) return;
      setPhase("preview");
      setMessage(error instanceof Error ? error.message : "Upload failed. Please try again.");
    } finally {
      if (uploadController.current === controller) uploadController.current = null;
    }
  }

  return <div className="grid gap-3">
    <span className="text-sm font-semibold">Video (optional)</span>
    <input ref={nativeInput} hidden type="file" accept="video/*" capture="user" onChange={e => {
      const chosen = e.target.files?.[0]; e.target.value = ""; if (chosen) stage(chosen);
    }} />
    <input ref={fileInput} hidden type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" onChange={e => {
      const chosen = e.target.files?.[0]; e.target.value = ""; if (chosen) stage(chosen);
    }} />
    {phase === "idle" && <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} disabled={disabled} onClick={() => void openCamera()}>Record video</button>
      <button type="button" className={secondary} disabled={disabled} onClick={() => fileInput.current?.click()}>Upload video</button>
      <button type="button" className={secondary} disabled={disabled} onClick={() => nativeInput.current?.click()}>Use device camera</button>
    </div>}
    {phase === "requesting" && <div className="flex items-center gap-3">
      <p role="status">Waiting for camera and microphone permission…</p>
      <button type="button" className={secondary} onClick={cancel}>Cancel</button>
    </div>}
    {(phase === "camera" || phase === "recording" || phase === "finishing") && <div className="max-w-2xl space-y-3">
      <video ref={live} className="aspect-video w-full rounded-sm bg-black object-contain" muted autoPlay playsInline aria-label="Live camera preview" />
      <div className="flex flex-wrap items-center gap-2">
        {phase === "camera" && <button type="button" className={primary} onClick={startRecording}>Start recording</button>}
        {phase === "recording" && <><button type="button" className="min-h-12 rounded-sm bg-red-700 px-5 font-semibold text-white" onClick={finishRecording}>Stop recording</button><span className="tabular-nums text-sm" aria-label="Recording time">{seconds}s / {RECORDING_SECONDS}s</span></>}
        {phase === "finishing" && <p role="status">Preparing preview…</p>}
        <button type="button" className={secondary} onClick={cancel}>Cancel</button>
      </div>
    </div>}
    {(phase === "preview" || phase === "uploading") && <div className="max-w-2xl space-y-3">
      <video key={preview} src={preview} controls playsInline className="max-h-[55vh] w-full rounded-sm bg-black" aria-label="Recorded video preview" />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} disabled={phase === "uploading"} onClick={() => void upload()}>{phase === "uploading" ? "Uploading…" : "Use this video"}</button>
        <button type="button" className={secondary} disabled={phase === "uploading"} onClick={cancel}>Discard / retake</button>
      </div>
    </div>}
    <p className="text-xs text-white/70">Record up to {RECORDING_SECONDS} seconds, or upload an MP4, MOV or WebM up to 50 MB. Avoid personal or medical details.</p>
    {message && <p role="status" className="text-sm">{message}</p>}
  </div>;
}
