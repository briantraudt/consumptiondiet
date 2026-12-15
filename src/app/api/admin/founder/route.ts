import { NextResponse } from "next/server";
import { isAdmin, parseYouTubeId } from "@/lib/admin";
import { appUrl } from "@/lib/config";
import { db } from "@/lib/db";
import { founderOutreachEnabled, founderScopes, validFounderNote } from "@/lib/founder-message";
import { hasFounderVideo } from "@/lib/founder-video";
import { addDays, isValidDate, localNow } from "@/lib/time";

function reply(message: string, status: number) { return NextResponse.json({ message }, { status }); }

export async function POST(request: Request) {
  if (!(await isAdmin())) return reply("Please sign in.", 401);
  if (request.headers.get("origin") !== new URL(appUrl()).origin) return reply("Invalid request origin.", 403);
  if (!founderOutreachEnabled()) return reply("Founder outreach is not enabled.", 503);
  let b: Record<string, unknown>;
  try {
    const input: unknown = await request.json();
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error();
    b = input as Record<string, unknown>;
  } catch { return reply("Invalid request.", 400); }
  const date = typeof b.date === "string" ? b.date : "";
  const today = localNow(new Date(), "America/Chicago").date;
  if (!isValidDate(date) || date < today || date > addDays(today, 30)) return reply("Choose a date within the next 30 days.", 400);
  const scopes = founderScopes(b.scope, b.selected);
  if (!scopes) return reply("Choose everyone or at least one eligible participant.", 400);
  if (b.confirm !== true) return reply("Confirm the audience and date.", 400);
  const supabase = db();
  if (b.remove === true) {
    const { error } = await supabase.from("founder_messages").delete().eq("send_date", date).in("scope_key", scopes);
    return error ? reply("Could not remove scheduled content.", 500) : reply("Removed from future morning texts. Already sent texts cannot be recalled.", 200);
  }
  const note = typeof b.note === "string" ? b.note.trim() : "";
  const url = typeof b.url === "string" ? b.url.trim() : "";
  const youtubeId = url ? parseYouTubeId(url) : null;
  const videoPath = typeof b.videoPath === "string" ? b.videoPath : "";
  if (videoPath && (url || !(await hasFounderVideo(videoPath)))) return reply("Choose one uploaded video or YouTube link.",400);
  if (!validFounderNote(note) || (url && !youtubeId)) return reply("Use a neutral note of up to 100 characters and a valid YouTube link.", 400);
  if (!note && !youtubeId && !videoPath) return reply("Write a note or add a video.", 400);
  if (scopes[0] !== "all") {
    const { data, error } = await supabase.from("enrollments").select("id,users!inner(id)")
      .in("id", scopes).in("status", ["active","scheduled"])
      .not("users.sms_consent_at","is",null).is("users.sms_opted_out_at",null);
    if (error) return reply("Could not verify participant.", 500);
    if (!data || data.length !== scopes.length) return reply("One or more participants are not eligible. Refresh the roster and select again.", 400);
  }
  const { error } = await supabase.from("founder_messages").upsert(scopes.map(scope => ({
    send_date: date, scope_key: scope, enrollment_id: scope === "all" ? null : scope,
    note: note || null, youtube_id: youtubeId, video_path: videoPath || null,
  })), { onConflict: "send_date,scope_key" });
  if (error) { console.error("Founder content save failed."); return reply("Could not save scheduled content.", 500); }
  return reply("Saved for the scheduled morning text. No extra text was sent.", 200);
}
