import { db } from "./db";
import { type UserRow,type EnrollmentRow,textPerson } from "./core";
import { founderOutreachEnabled } from "./founder-message";

export const FOUNDER_DISCLOSURE = "Founder notes may be included in your one daily text. We no longer send separate founder texts. Reply STOP to end all messages.";
export async function handleFounderConsent(user: UserRow, body: string, _now: Date): Promise<boolean> {
  void _now;
  const command = body.trim().toUpperCase();
  if (!["FOUNDER", "FOUNDER ON", "FOUNDER OFF"].includes(command)) return false;
  if (user.sms_consent_at && !user.sms_opted_out_at) await textPerson(user, "command", FOUNDER_DISCLOSURE);
  return true;
}
export async function revokeFounderConsent(userId:string){
  if(founderOutreachEnabled()){
    try {
      const supabase=db();
      const {error}=await supabase.from("founder_extra_consent").delete().eq("user_id",userId);
      const {data:enrollments,error:enrollmentError}=await supabase.from("enrollments").select("id").eq("user_id",userId);
      if(error||enrollmentError)console.error("Could not clear founder access.");
      if(enrollments?.length){const {error:accessError}=await supabase.from("founder_video_access").delete().in("enrollment_id",enrollments.map(e=>e.id));if(accessError)console.error("Could not revoke video access.");}
    } catch { console.error("Could not clear founder access."); }
  }
}
// The annual program does not allow a second scheduled or founder-initiated SMS.
export function eligibleFounderExtra(_e: EnrollmentRow, _now: Date): boolean { void _e; void _now; return false; }
export async function sendFounderExtra(_e: EnrollmentRow, _note: string, _path: string, _now: Date): Promise<"sent"|"ineligible"|"already"|"failed"> {
  void _e; void _note; void _path; void _now;
  return "ineligible";
}
