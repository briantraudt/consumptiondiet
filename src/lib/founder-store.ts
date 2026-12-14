import { createFounderVideoLink, purgeFounderVideoObjects } from "./founder-video";
import { db } from "./db";
import { founderOutreachEnabled, selectFounderMessage, type FounderMessage } from "./founder-message";

/** Founder outreach never blocks the regular daily message if its optional store is unavailable. */
export async function getFounderMessage(enrollmentId: string, date: string): Promise<FounderMessage | undefined> {
  if (!founderOutreachEnabled()) return undefined;
  try {
    const { data, error } = await db().from("founder_messages")
      .select("enrollment_id,note,youtube_id,video_path").eq("send_date", date)
      .or(`enrollment_id.is.null,enrollment_id.eq.${enrollmentId}`);
    if (error) throw error;
    const message = selectFounderMessage(data ?? [], enrollmentId);
    if (message?.video_path) return {...message,private_url:await createFounderVideoLink(enrollmentId,message.video_path)};
    return message;
  } catch {
    console.error("Founder outreach unavailable; sending ordinary morning prompt.");
    return undefined;
  }
}

/** Remove expired scheduled copy after all US delivery dates have passed. Sent SMS
 * remains subject to the existing 90-day retention policy. */
export async function purgeFounderMessages(now: Date): Promise<boolean> {
  if (!founderOutreachEnabled()) return true;
  try {
    const cutoff = new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0,10);
    const { error } = await db().from("founder_messages").delete().lt("send_date",cutoff);
    const {error:verifyError}=await db().from("founder_video_verifications").delete().lt("expires_at",now.toISOString());
    const {error:accessError}=await db().from("founder_video_access").delete().lt("expires_at",now.toISOString());
    const {error:sendError}=await db().from("founder_extra_sends").delete().lt("send_date",new Date(now.getTime()-90*86400000).toISOString().slice(0,10));
    return !error && !accessError && !verifyError && !sendError && await purgeFounderVideoObjects(now);
  } catch { return false; }
}
