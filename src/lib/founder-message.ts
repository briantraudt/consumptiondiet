import { toSmsText } from "./inbound";
import { namesSensitiveHabit } from "./parse";
import { texts } from "./texts";

export type FounderMessage = { note: string | null; youtube_id: string | null; video_path?: string | null; private_url?: string | null };
export function founderOutreachEnabled(): boolean {
  return process.env.FOUNDER_OUTREACH_ENABLED === "true";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** "all" is exclusive. A selected group stores one scheduled row per enrollment. */
export function founderScopes(scope: unknown, selected: unknown): string[] | null {
  if (scope === "all") return selected === undefined ? ["all"] : null;
  if (scope !== "selected") return typeof scope === "string" && UUID.test(scope) && selected === undefined ? [scope.toLowerCase()] : null;
  if (!Array.isArray(selected) || selected.length < 1 || selected.length > 500 ||
      !selected.every(id => typeof id === "string" && UUID.test(id))) return null;
  return [...new Set(selected.map(id => id.toLowerCase()))];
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
  const note = message.note && validFounderNote(message.note) ? "From Brian: " + message.note : "";
  const video = message.private_url || (message.youtube_id && /^[A-Za-z0-9_-]{11}$/.test(message.youtube_id)
    ? "https://youtu.be/" + message.youtube_id : p.videoUrl);
  // Personal note replaces the generic prompt, not a second message. A video
  // takes precedence when both cannot fit within one SMS segment.
  return texts.morning({ ...p, prompt: note || p.prompt, videoUrl: video });
}
