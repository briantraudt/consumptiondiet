import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageShell } from "@/components/page-shell";
import { PrivateVideoPlayer } from "@/components/private-video-player";
import { founderOutreachEnabled } from "@/lib/founder-message";
import { hashVideoToken } from "@/lib/founder-video";
import { smsNumber } from "@/lib/config";
export const metadata:Metadata={title:"A message from Brian | Consumption Diet",robots:{index:false,follow:false},referrer:"no-referrer"};
export const dynamic="force-dynamic";
export default async function PrivateVideo({params}:{params:Promise<{token:string}>}){
  const {token}=await params;
  if(!founderOutreachEnabled()||!/^[A-Za-z0-9_-]{24}$/.test(token))notFound();
  const {data:access,error}=await db().from("founder_video_access").select("token_hash")
    .eq("token_hash",hashVideoToken(token)).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(error||!access)notFound();
  const number=smsNumber();
  return <PageShell><h1 className="text-3xl font-semibold">A message from Brian.</h1>
    <PrivateVideoPlayer token={token} number={number?.e164??null}/>
  </PageShell>;
}
