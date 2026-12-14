import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageShell } from "@/components/page-shell";
import { founderOutreachEnabled } from "@/lib/founder-message";
import { VIDEO_BUCKET,VIDEO_PATH,hashVideoToken } from "@/lib/founder-video";
export const metadata:Metadata={title:"A message from Brian | Consumption Diet",robots:{index:false,follow:false},referrer:"no-referrer"};
export const dynamic="force-dynamic";
export default async function PrivateVideo({params}:{params:Promise<{token:string}>}){
  const {token}=await params;
  if(!founderOutreachEnabled()||!/^[A-Za-z0-9_-]{24}$/.test(token))notFound();
  const {data:access,error}=await db().from("founder_video_access").select("video_path,enrollment_id")
    .eq("token_hash",hashVideoToken(token)).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(error||!access||!VIDEO_PATH.test(access.video_path))notFound();
  const {data:eligible}=await db().from("enrollments").select("id,users!inner(id)")
    .eq("id",access.enrollment_id).in("status",["active","scheduled","completed"])
    .not("users.sms_consent_at","is",null).is("users.sms_opted_out_at",null).maybeSingle();
  if(!eligible)notFound();
  const {data:signed,error:storageError}=await db().storage.from(VIDEO_BUCKET).createSignedUrl(access.video_path,300);
  if(storageError||!signed)notFound();
  return <PageShell><h1 className="text-3xl font-semibold">A message from Brian.</h1>
    <video className="mt-6 w-full rounded-sm bg-black" controls playsInline preload="metadata" src={signed.signedUrl}>
      Your browser does not support video playback.
    </video>
    <p className="mt-4 text-white/75">This link is intended for you. Please keep it private. Refresh the page if playback expires.</p></PageShell>;
}
