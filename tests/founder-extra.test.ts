import { describe,expect,it } from "vitest";
import { eligibleFounderExtra } from "@/lib/founder-extra";
import type { EnrollmentRow } from "@/lib/core";
import { hashVideoToken, videoPath, VIDEO_PATH } from "@/lib/founder-video";
import { founderMorning } from "@/lib/founder-message";

const base = {
  status:"active",habit_slug:"social-media",start_date:"2027-01-01",offset_days:0,paid_at:null,trial_ends_on:"2027-01-07",
  users:{timezone:"America/Chicago",sms_consent_at:"2026-12-31T20:00:00Z",sms_opted_out_at:null}
} as EnrollmentRow;
const now=new Date("2027-01-05T16:00:00Z");
describe("founder extra eligibility",()=>{
  it("allows only active trial or paid days during local daytime",()=>{
    expect(eligibleFounderExtra(base,now)).toBe(true);
    expect(eligibleFounderExtra({...base,status:"paused"},now)).toBe(false);
    expect(eligibleFounderExtra({...base,status:"scheduled"},now)).toBe(false);
    expect(eligibleFounderExtra(base,new Date("2027-01-05T08:00:00Z"))).toBe(false);
    expect(eligibleFounderExtra(base,new Date("2027-01-08T16:00:00Z"))).toBe(false);
    expect(eligibleFounderExtra({...base,paid_at:"2027-01-05T16:00:00Z"},new Date("2027-01-08T16:00:00Z"))).toBe(true);
  });
  it("honors opt-out and missing program consent",()=>{
    expect(eligibleFounderExtra({...base,users:{...base.users,sms_opted_out_at:now.toISOString()}},now)).toBe(false);
    expect(eligibleFounderExtra({...base,users:{...base.users,sms_consent_at:null}},now)).toBe(false);
  });
});
describe("private video",()=>{
  it("uses random safe paths and stores token hashes",()=>{
    const path=videoPath("video/quicktime");
    expect(path).toMatch(VIDEO_PATH);expect(path.endsWith(".mov")).toBe(true);
    expect(videoPath("video/quicktime")).not.toBe(path);
    expect(hashVideoToken("abc")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashVideoToken("abc")).not.toBe(hashVideoToken("def"));
  });
  it("uses the private link rather than a public video",()=>{
    const body=founderMorning({day:1,prompt:"Make today count.",videoUrl:"https://example.com/watch",missedYesterday:false},{note:"Keep going.",youtube_id:null,private_url:"https://www.consumptiondiet.com/v/abcdefghijklmnopqrstuvwx"});
    expect(body).toContain("/v/abcdefghijklmnopqrstuvwx");expect(body).not.toContain("example.com");
  });
});
