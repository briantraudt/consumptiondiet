import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { appUrl } from "@/lib/config";
import { db } from "@/lib/db";
import { ENROLLMENT_SELECT,type EnrollmentRow } from "@/lib/core";
import { sendFounderExtra } from "@/lib/founder-extra";
import { founderOutreachEnabled } from "@/lib/founder-message";
export async function POST(request:Request){
  const reply=(message:string,status:number)=>NextResponse.json({message},{status});
  if(!(await isAdmin()))return reply("Sign in.",401);
  if(request.headers.get("origin")!==new URL(appUrl()).origin)return reply("Invalid origin.",403);
  if(!founderOutreachEnabled())return reply("Outreach disabled.",503);
  const b=await request.json().catch(()=>null) as {scope?:unknown;note?:unknown;videoPath?:unknown;confirm?:unknown}|null;
  if(!b||b.confirm!==true||typeof b.scope!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.scope))return reply("Confirm one participant.",400);
  const {data,error}=await db().from("enrollments").select(ENROLLMENT_SELECT).eq("id",b.scope).maybeSingle();
  if(error||!data)return reply("Participant not available.",400);
  const result=await sendFounderExtra(data as EnrollmentRow,typeof b.note==="string"?b.note.trim():"",typeof b.videoPath==="string"?b.videoPath:"",new Date());
  return result==="sent"?reply("Submitted to the SMS provider. Delivery is not yet confirmed.",200):result==="already"?reply("An extra message was already attempted today.",409):result==="ineligible"?reply("Not eligible: check extra-message consent, active challenge, local time (9 AM to 8 PM), or video.",400):reply("Send not confirmed. Do not retry today; check provider logs.",502);
}
