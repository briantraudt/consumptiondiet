import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { appUrl } from "@/lib/config";
import { db } from "@/lib/db";
import { founderOutreachEnabled } from "@/lib/founder-message";
import { VIDEO_BUCKET, VIDEO_MAX_BYTES, VIDEO_TYPES, videoPath } from "@/lib/founder-video";
export async function POST(request:Request) {
  if (!(await isAdmin())) return NextResponse.json({message:"Sign in."},{status:401});
  if (request.headers.get("origin") !== new URL(appUrl()).origin) return NextResponse.json({message:"Invalid origin."},{status:403});
  if (!founderOutreachEnabled()) return NextResponse.json({message:"Outreach disabled."},{status:503});
  const b=await request.json().catch(()=>null) as {type?:unknown;size?:unknown}|null;
  if(!b||typeof b.type!=="string"||!VIDEO_TYPES.includes(b.type)||typeof b.size!=="number"||!Number.isInteger(b.size)||b.size<1||b.size>VIDEO_MAX_BYTES)
    return NextResponse.json({message:"Choose an MP4, MOV or WebM under 50 MB."},{status:400});
  const path=videoPath(b.type);
  const {data,error}=await db().storage.from(VIDEO_BUCKET).createSignedUploadUrl(path);
  if(error||!data)return NextResponse.json({message:"Could not prepare private upload."},{status:500});
  return NextResponse.json({path,url:data.signedUrl});
}
