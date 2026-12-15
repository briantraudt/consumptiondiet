import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { appUrl } from "@/lib/config";
import { db } from "@/lib/db";
import { founderOutreachEnabled } from "@/lib/founder-message";
import { hashVideoToken,VIDEO_BUCKET,VIDEO_PATH } from "@/lib/founder-video";
export async function POST(request:Request){
  const reply=(body:Record<string,unknown>,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
  if(!founderOutreachEnabled()||request.headers.get("origin")!==new URL(appUrl()).origin)return reply({message:"Unavailable."},403);
  const b=await request.json().catch(()=>null) as {token?:unknown;nonce?:unknown}|null;
  if(!b||typeof b.token!=="string"||!/^[A-Za-z0-9_-]{24}$/.test(b.token))return reply({message:"Invalid link."},404);
  const hash=hashVideoToken(b.token),now=new Date().toISOString(),supabase=db();
  const {data:access,error}=await supabase.from("founder_video_access").select("video_path,enrollment_id")
    .eq("token_hash",hash).gt("expires_at",now).maybeSingle();
  if(error||!access||!VIDEO_PATH.test(access.video_path))return reply({message:"This link has expired."},404);
  const {data:eligible}=await supabase.from("enrollments").select("id,users!inner(id)")
    .eq("id",access.enrollment_id).in("status",["active","scheduled","completed"])
    .not("users.sms_consent_at","is",null).is("users.sms_opted_out_at",null).maybeSingle();
  if(!eligible)return reply({message:"This video is unavailable."},404);
  if(b.nonce===undefined){
    const {count,error:countError}=await supabase.from("founder_video_verifications").select("code",{count:"exact",head:true})
      .eq("token_hash",hash).gt("expires_at",now);
    if(countError||(count??0)>=10)return reply({message:"Too many attempts. Try again in ten minutes."},429);
    const nonce=randomBytes(24).toString("base64url"),code=randomBytes(6).toString("hex").toUpperCase();
    const {error:insertError}=await supabase.from("founder_video_verifications").insert({nonce_hash:hashVideoToken(nonce),code,token_hash:hash,enrollment_id:access.enrollment_id,expires_at:new Date(Date.now()+600000).toISOString()});
    if(insertError)return reply({message:"Could not verify."},500);
    return reply({nonce,code});
  }
  if(typeof b.nonce!=="string"||!/^[A-Za-z0-9_-]{32}$/.test(b.nonce))return reply({message:"Invalid verification."},400);
  const {data:verification}=await supabase.from("founder_video_verifications").select("approved_at")
    .eq("nonce_hash",hashVideoToken(b.nonce)).eq("token_hash",hash).gt("expires_at",now).maybeSingle();
  if(!verification)return reply({message:"Verification expired. Start again."},410);
  if(!verification.approved_at)return reply({pending:true},202);
  const {data:signed,error:storageError}=await supabase.storage.from(VIDEO_BUCKET).createSignedUrl(access.video_path,300);
  if(storageError||!signed)return reply({message:"Video could not load."},500);
  return reply({url:signed.signedUrl});
}
