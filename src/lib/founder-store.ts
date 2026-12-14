import { db } from "./db";
import { founderOutreachEnabled, selectFounderMessage, type FounderMessage } from "./founder-message";

/** Founder outreach never blocks the regular daily message if its optional store is unavailable. */
export async function getFounderMessage(enrollmentId: string, date: string): Promise<FounderMessage | undefined> {
  if (!founderOutreachEnabled()) return undefined;
  try {
    const { data, error } = await db().from("founder_messages")
      .select("enrollment_id,note,youtube_id").eq("send_date", date)
      .or(`enrollment_id.is.null,enrollment_id.eq.${enrollmentId}`);
    if (error) throw error;
    return selectFounderMessage(data ?? [], enrollmentId);
  } catch {
    console.error("Founder outreach unavailable; sending ordinary morning prompt.");
    return undefined;
  }
}
