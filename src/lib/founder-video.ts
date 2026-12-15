import { randomBytes, createHash } from "node:crypto";
import { db } from "./db";
import { appUrl } from "./config";
export const VIDEO_BUCKET = "founder-videos";
export { VIDEO_MAX_BYTES } from "./video-format";
import { VIDEO_TYPES as supportedTypes } from "./video-format";
export const VIDEO_TYPES: readonly string[] = supportedTypes;
export const VIDEO_PATH = /^[0-9a-f]{32}\.(mp4|mov|webm)$/;
export function videoPath(type: string) {
  return randomBytes(16).toString("hex") + "." + (type === "video/quicktime" ? "mov" : type === "video/webm" ? "webm" : "mp4");
}
export function hashVideoToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
export async function hasFounderVideo(path: string): Promise<boolean> {
  if (!VIDEO_PATH.test(path)) return false;
  const {data,error}=await db().storage.from(VIDEO_BUCKET).list("",{search:path,limit:10});
  return !error && Boolean(data?.some(o=>o.name===path && o.created_at && Date.parse(o.created_at)>Date.now()-2*86400000));
}
export async function createFounderVideoLink(enrollmentId: string,path:string):Promise<string> {
  if (!VIDEO_PATH.test(path)) throw new Error("Invalid video.");
  const token = randomBytes(18).toString("base64url");
  const {error} = await db().from("founder_video_access").insert({
    token_hash:hashVideoToken(token),enrollment_id:enrollmentId,video_path:path,
    expires_at:new Date(Date.now()+7*86400000).toISOString(),
  });
  if(error) throw new Error("Could not create video access.");
  return appUrl()+"/v/"+token;
}

/** Verify possession of the enrolled phone without sending an extra SMS. */
export async function approveVideoFromPhone(userId:string,body:string,now:Date=new Date()):Promise<boolean>{
  const match=body.trim().match(/^VIDEO ([A-F0-9]{12})$/i);
  if(!match)return false;
  const {data:enrollments,error}=await db().from("enrollments").select("id").eq("user_id",userId);
  if(error||!enrollments?.length)return true;
  await db().from("founder_video_verifications").update({approved_at:now.toISOString()})
    .eq("code",match[1].toUpperCase()).in("enrollment_id",enrollments.map(e=>e.id))
    .gt("expires_at",now.toISOString()).is("approved_at",null);
  return true;
}

/** Never delete an object that still has a scheduled use or a valid access link.
 * Uploaded files have a 40-day retention window, longer than the 30-day scheduling horizon plus seven-day playback window. */
export async function purgeFounderVideoObjects(now:Date):Promise<boolean>{
  if(now.getUTCHours()!==3||now.getUTCMinutes()>=15)return true;
  const supabase=db(),bucket=supabase.storage.from(VIDEO_BUCKET);
  const {data:objects,error}=await bucket.list("",{limit:1000,sortBy:{column:"created_at",order:"asc"}});
  if(error)return false;
  const cutoff=now.getTime()-40*86400000;
  for(const object of (objects??[]).filter(o=>VIDEO_PATH.test(o.name)&&o.created_at&&Date.parse(o.created_at)<cutoff).slice(0,100)){
    const [planned,access]=await Promise.all([
      supabase.from("founder_messages").select("scope_key",{count:"exact",head:true}).eq("video_path",object.name),
      supabase.from("founder_video_access").select("token_hash",{count:"exact",head:true}).eq("video_path",object.name).gt("expires_at",now.toISOString()),
    ]);
    if(planned.error||access.error)return false;
    if((planned.count??0)===0&&(access.count??0)===0){
      const {error:removeError}=await bucket.remove([object.name]);
      if(removeError)return false;
    }
  }
  return true;
}
