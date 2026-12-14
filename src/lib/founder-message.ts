import { toSmsText } from "./inbound";
import { namesSensitiveHabit } from "./parse";
import { texts } from "./texts";

export type FounderMessage = { note: string | null; youtube_id: string | null; video_path?: string | null; private_url?: string | null };
export function founderOutreachEnabled(): boolean {
  return process.env.FOUNDER_OUTREACH_ENABLED === "true";
}

export function validFounderNote(note: string): boolean {
  return note.length <= 100 && !/[\r\n]/.test(note) &&
    toSmsText(note) === note && !namesSensitiveHabit(note) &&
    !/(https?:|www\.|\b\d{3}[-. ]?\d{3}[-. ]?\d{4}\b)/i.test(note);
}

export function selectFounderMessage(rows: (FounderMessage & { enrollment_id: string | null })[], id: string): FounderMessage | undefined {
  return rows.find(row => row.enrollment_id === id) ?? rows.find(row => row.enrollment_id === null);
}

export function founderMorning(p: Parameters<typeof texts.morning>[0], message?: FounderMessage): string {
  if (!message) return texts.morning(p);
  const note = message.note && validFounderNote(message.note) ? " From Brian: " + message.note : "";
  const video = message.private_url || (message.youtube_id && /^[A-Za-z0-9_-]{11}$/.test(message.youtube_id)
    ? "https://youtu.be/" + message.youtube_id : p.videoUrl);
  const body = texts.morning({ ...p, videoUrl: video }) + note;
  if (body.length <= 306) return body;
  return texts.morning({ ...p, prompt: "Choose one small action that supports your goal today.", videoUrl: video }) + note;
}
