import { isPilotHabit } from "./habits";
import { db } from "./db";
import { type UserRow,type EnrollmentRow,textPerson,logMessage,effectiveDay } from "./core";
import { founderOutreachEnabled,validFounderNote } from "./founder-message";
import { createFounderVideoLink,hasFounderVideo } from "./founder-video";
import { localNow,diffDays } from "./time";
import { sendSms } from "./twilio";

export const FOUNDER_DISCLOSURE = "Optional: Brian can send up to one extra personal text or video per day during your challenge. Msg & data rates may apply. Reply FOUNDER ON to opt in, FOUNDER OFF to stop extra notes, STOP to stop all texts.";
export async function handleFounderConsent(user:UserRow,body:string,now:Date):Promise<boolean>{
  const command=body.trim().toUpperCase();
  if(!["FOUNDER","FOUNDER ON","FOUNDER OFF"].includes(command))return false;
  if(!founderOutreachEnabled()||!user.sms_consent_at||user.sms_opted_out_at)return true;
  if(command==="FOUNDER"){await textPerson(user,"command",FOUNDER_DISCLOSURE);return true;}
  const {error}=await db().from("founder_extra_consent").upsert({user_id:user.id,consented_at:command==="FOUNDER ON"?now.toISOString():null},{onConflict:"user_id"});
  if(error){await textPerson(user,"command","Could not update your preference. Please try again.");return true;}
  await textPerson(user,"command",command==="FOUNDER ON"?"Extra notes are on. Reply FOUNDER OFF any time to stop them.":"Extra notes are off. Your regular challenge continues.");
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
export function eligibleFounderExtra(e:EnrollmentRow,now:Date):boolean{
  if(!isPilotHabit(e.habit_slug)||e.status!=="active"||!e.users.sms_consent_at||e.users.sms_opted_out_at)return false;
  const local=localNow(now,e.users.timezone),day=effectiveDay(e,local.date);
  return day>=1&&day<=30&&local.minutes>=9*60&&local.minutes<20*60&&Boolean(e.paid_at||(e.trial_ends_on&&diffDays(local.date,e.trial_ends_on)<=0));
}
/** A reserved attempt is never retried automatically, including ambiguous provider failures. */
export async function sendFounderExtra(e:EnrollmentRow,note:string,path:string,now:Date):Promise<"sent"|"ineligible"|"already"|"failed">{
  if(!founderOutreachEnabled()||!validFounderNote(note)||(!note&&!path)||!eligibleFounderExtra(e,now))return "ineligible";
  const local=localNow(now,e.users.timezone);
  const {data:consent,error:consentError}=await db().from("founder_extra_consent").select("consented_at").eq("user_id",e.user_id).maybeSingle();
  if(consentError||!consent?.consented_at||Date.parse(consent.consented_at)<Date.parse(e.users.sms_consent_at!))return "ineligible";
  if(path&&!(await hasFounderVideo(path)))return "ineligible";
  const {error}=await db().from("founder_extra_sends").insert({enrollment_id:e.id,send_date:local.date});
  if(error)return error.code==="23505"?"already":"failed";
  try{
    const [u,c,s]=await Promise.all([
      db().from("users").select("sms_consent_at,sms_opted_out_at").eq("id",e.user_id).maybeSingle(),
      db().from("founder_extra_consent").select("consented_at").eq("user_id",e.user_id).maybeSingle(),
      db().from("enrollments").select("status").eq("id",e.id).maybeSingle()
    ]);
    if(u.error||c.error||s.error||s.data?.status!=="active"||!u.data?.sms_consent_at||u.data.sms_opted_out_at||!c.data?.consented_at||Date.parse(c.data.consented_at)<Date.parse(u.data.sms_consent_at))return "ineligible";
    const video=path?await createFounderVideoLink(e.id,path):"";
    const body=("From Brian: "+(note||"A little encouragement for you today.")+(video?" Video: "+video:"")).trim();
    const sid=await sendSms(e.users.phone,body);
    await logMessage({userId:e.user_id,enrollmentId:e.id,direction:"out",kind:"system",body,sid});
    await db().from("founder_extra_sends").update({state:"sent"}).eq("enrollment_id",e.id).eq("send_date",local.date);
    return "sent";
  }catch{
    await db().from("founder_extra_sends").update({state:"unknown"}).eq("enrollment_id",e.id).eq("send_date",local.date);
    return "failed";
  }
}
