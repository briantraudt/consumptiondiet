import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { isAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { getHabit } from "@/lib/habits";
export const metadata: Metadata = { title: "Participant | Consumption Diet", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function ParticipantPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect("/admin");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: enrollment, error } = await db().from("enrollments")
    .select("id,user_id,habit_slug,status,start_date,created_at,users!inner(first_name,phone,sms_consent_at,sms_opted_out_at)")
    .eq("id",id).in("status",["active","scheduled"]).not("users.sms_consent_at","is",null).is("users.sms_opted_out_at",null).maybeSingle();
  if (error) throw new Error("Unable to load participant.");
  if (!enrollment) notFound();
  const user = (Array.isArray(enrollment.users) ? enrollment.users[0] : enrollment.users) as { first_name: string | null; phone: string };
  const cutoff = new Date(new Date().getTime() - 90 * 86400000).toISOString();
  const [messages, checks] = await Promise.all([
    db().from("messages").select("id,direction,kind,body,created_at")
      .eq("user_id",enrollment.user_id).is("partner_id",null)
      .gte("created_at",enrollment.created_at > cutoff ? enrollment.created_at : cutoff).neq("body","").order("created_at",{ascending:false}).limit(100),
    db().from("check_ins").select("day_number,won").eq("enrollment_id",id).order("day_number"),
  ]);
  return <PageShell wide>
    <Link className="text-sm underline" href="/admin">Back to dashboard</Link>
    <h1 className="mt-5 text-3xl font-semibold">{user.first_name || "Participant"}</h1>
    <p className="mt-2 text-white/75">Ending {user.phone.slice(-4)} · {getHabit(enrollment.habit_slug)?.name ?? "Custom goal"} · {enrollment.status}</p>
    <h2 className="mt-8 text-xl font-semibold">Challenge check-ins</h2>
    {checks.error ? <p>Could not load check-ins.</p> : <p className="mt-2">{(checks.data ?? []).filter(c=>c.won).length} days won · {(checks.data ?? []).filter(c=>!c.won).length} off-plan days</p>}
    <h2 className="mt-8 text-xl font-semibold">Recent conversation</h2>
    <p className="mt-2 text-sm text-white/70">Private service records, latest 100 messages since enrollment, within 90 days. Not a live emergency inbox. Review only to support this participant.</p>
    {messages.error ? <p>Could not load conversation.</p> : <ol className="mt-5 grid gap-3">
      {(messages.data ?? []).slice().reverse().map(m => <li key={m.id} className={"max-w-2xl rounded-sm border border-white/15 p-4 " + (m.direction === "in" ? "bg-white/10" : "bg-[#163c31]")}>
        <p className="text-xs text-white/70">{m.direction === "in" ? "Participant" : m.kind === "coach" ? "AI coach" : "Service · " + m.kind} · {new Date(m.created_at).toISOString().slice(0,16).replace("T"," ")} UTC</p>
        <p className="mt-2 whitespace-pre-wrap break-words">{m.body}</p>
      </li>)}
    </ol>}
  </PageShell>;
}
