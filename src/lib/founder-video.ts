import { randomBytes, createHash } from "node:crypto";
import { db } from "./db";
import { appUrl } from "./config";
export const VIDEO_BUCKET = "founder-videos";
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_TYPES = ["video/mp4","video/quicktime","video/webm"];
export const VIDEO_PATH = /^[0-9a-f]{32}\.(mp4|mov|webm)$/;
export function videoPath(type: string) {
  return randomBytes(16).toString("hex") + "." + (type === "video/quicktime" ? "mov" : type === "video/webm" ? "webm" : "mp4");
}
export function hashVideoToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
export async function hasFounderVideo(path: string): Promise<boolean> {
  if (!VIDEO_PATH.test(path)) return false;
  const { data,error } = await db().storage.from(VIDEO_BUCKET).info(path);
  return !error && Boolean(data);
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
export async function approveVideoFromPhone(userId:string,body:string):Promise<boolean>{
  const match=body.trim().match(/^VIDEO ([A-F0-9]{12})$/i);
  if(!match)return false;
  const {data:enrollments,error}=await db().from("enrollments").select("id").eq("user_id",userId);
  if(error||!enrollments?.length)return true;
  await db().from("founder_video_verifications").update({approved_at:new Date().toISOString()})
    .eq("code",match[1].toUpperCase()).in("enrollment_id",enrollments.map(e=>e.id))
    .gt("expires_at",new Date().toISOString()).is("approved_at",null);
  return true;
}
