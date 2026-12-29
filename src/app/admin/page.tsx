import Link from "next/link";
import { withingsEnabled } from "@/lib/withings-api";
import { smsNumber, smsReady } from "@/lib/config";
import type { Metadata } from "next";
import { FounderOutreach } from "@/components/founder-outreach";
import { founderOutreachEnabled } from "@/lib/founder-message";
import { encouragementFlag } from "@/lib/encouragement-flags";
import { effectiveDay } from "@/lib/core";
import { AdminLogin, VideoForm } from "@/components/admin-forms";
import { PageShell } from "@/components/page-shell";
import { isAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { getHabit } from "@/lib/habits";
import { addDays, formatDate, localNow } from "@/lib/time";

export const metadata: Metadata = { title: "Admin | Consumption Diet", robots: { index: false } };
export const dynamic = "force-dynamic";

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-sm border border-white/15 bg-white/5 p-4">
      <p className="text-3xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-white/70">{label}</p>
    </div>
  );
}

export default async function AdminPage() {
  if (!(await isAdmin())) {
    return (
      <PageShell>
        <h1 className="mb-8 text-3xl font-semibold">Admin</h1>
        <AdminLogin />
      </PageShell>
    );
  }

  const today = localNow(new Date(), "America/Chicago").date;
  const yesterday = addDays(today, -1);
  const supabase = db();

  const [enrollments, videos, customHabits, yesterdayAsked, yesterdayAnswered, waiting] = await Promise.all([
    supabase.from("enrollments").select("status, habit_slug, paid_at, pause_reason").neq("status", "pending_payment"),
    supabase.from("videos").select("video_date, youtube_id, title").order("video_date", { ascending: false }).limit(10),
    supabase.from("custom_habit_counts").select("habit, signups").limit(15),
    supabase.from("scheduled_sends").select("id", { count: "exact", head: true }).eq("kind", "morning").eq("send_date", yesterday),
    supabase.from("check_ins").select("id", { count: "exact", head: true }).eq("day", yesterday),
    supabase.from("users").select("id", { count: "exact", head: true }).eq("convo_state", "web_pending"),
  ]);

  const enabled = founderOutreachEnabled();
  const [roster, planned] = enabled ? await Promise.all([
    supabase.from("enrollments").select("id,status,start_date,offset_days,users!inner(first_name,phone,timezone),check_ins(day_number,won)")
      .in("status", ["active","scheduled"]).not("users.sms_consent_at","is",null)
      .is("users.sms_opted_out_at",null).order("id").limit(500),
    supabase.from("founder_messages").select("send_date,scope_key,note,youtube_id,video_path").gte("send_date",today)
      .order("send_date").limit(500),
  ]) : [null,null];
  const rosterRows = (roster?.data ?? []).map(r => {
    const user = (Array.isArray(r.users) ? r.users[0] : r.users) as { first_name: string | null; phone: string; timezone: string } | undefined;
    const day = Math.max(0, Math.min(365,effectiveDay({ start_date: r.start_date, offset_days: r.offset_days },localNow(new Date(),user?.timezone ?? "America/Chicago").date)));
    return {
      flag: encouragementFlag(day, r.check_ins ?? []),
      id: r.id as string, name: user?.first_name || "Participant", phoneEnd: user?.phone.slice(-4) ?? "",
      status: r.status as string, day,
    };
  });
  const rows = enrollments.data ?? [];
  const byStatus = (status: string) => rows.filter((r) => r.status === status).length;
  const signups = rows.filter((r) => r.status !== "referred_out" && r.status !== "canceled");
  const paid = rows.filter((r) => r.paid_at);
  const unpaidAfterTrial = rows.filter((r) => r.status === "paused" && r.pause_reason === "unpaid").length;
  const habitCounts = new Map<string, number>();
  for (const r of signups) habitCounts.set(r.habit_slug, (habitCounts.get(r.habit_slug) ?? 0) + 1);
  const asked = yesterdayAsked.count ?? 0;
  const answered = yesterdayAnswered.count ?? 0;
  const hasToday = (videos.data ?? []).some((v) => v.video_date === today);

  return (
    <PageShell wide>
      <h1 className="text-3xl font-semibold">Admin</h1>

      <section className="mt-6 rounded-sm border border-white/15 p-4" aria-labelledby="launch-readiness">
        <h2 id="launch-readiness" className="text-lg font-semibold">Launch configuration</h2>
        <ul className="mt-2 grid gap-1 text-sm text-white/80">
          <li>SMS: {smsReady() ? "Enabled (verify actual carrier delivery)" : "Disabled — no live enrollment texts"}</li>
          <li>Stripe: {process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET ? "Configured (verify checkout)" : "Missing payment credentials"}</li>
          <li>Scheduler: {process.env.CRON_SECRET ? "Authenticated cron configured" : "Missing CRON_SECRET"}</li>
          <li>Coach: {process.env.ANTHROPIC_API_KEY ? "Direct provider configured" : process.env.AI_GATEWAY_API_KEY || process.env.VERCEL === "1" ? "Gateway available (live test required)" : "Missing provider credentials"}</li>
        </ul>
      </section>
      <section className="mt-8" aria-labelledby="numbers">
        <h2 className="text-xl font-semibold" id="numbers">Numbers</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="On the list, not texted yet" value={waiting.count ?? 0} />
          <Stat label="Signups" value={signups.length} />
          <Stat label="Paid annual plans" value={paid.length} />
          <Stat label="Gross annual payments" value={`$${paid.length * 12}`} />
          <Stat label="Active now" value={byStatus("active")} />
          <Stat label="Starting soon" value={byStatus("scheduled")} />
          <Stat label="Free week ended, not paid" value={unpaidAfterTrial} />
          <Stat label="Paused" value={byStatus("paused") - unpaidAfterTrial} />
          <Stat label="Finished" value={byStatus("completed")} />
          <Stat label="Check-in rate yesterday" value={asked ? `${Math.round((answered / asked) * 100)}%` : "No data"} />
        </div>
      </section>

      {enabled ? (roster?.error || planned?.error ? (
        <p className="mt-8 text-sm text-[#ffb4b4]">Founder outreach could not load. Check database configuration.</p>
      ) : (
        <FounderOutreach today={today} tomorrow={addDays(today,1)} participants={rosterRows} planned={planned?.data ?? []} />
      )) : <p className="mt-8 text-sm text-white/70">Founder outreach is disabled pending configuration.</p>}
      {rosterRows.length === 500 && <p className="text-sm text-white/70">Showing the first 500 eligible participants. Group content applies to every eligible morning send.</p>}
      <section className="mt-12 rounded-sm border border-white/15 bg-white/5 p-5" aria-labelledby="scale">
        <h2 className="text-xl font-semibold" id="scale">Connected scales</h2>
        <p className="mt-2 text-sm text-white/75">{withingsEnabled() && smsReady() && smsNumber() ? "Withings account linking is enabled. Participants can connect through the private scale dashboard." : "Withings integration is built. Developer credentials and SMS verification must be configured before connecting a real scale."}</p>
        <Link href="/scale" className="mt-3 inline-flex min-h-11 items-center underline">Open private scale dashboard</Link>
      </section>
      <section className="mt-12" aria-labelledby="video">
        <h2 className="text-xl font-semibold" id="video">{enabled ? "Legacy YouTube videos" : "Daily video"}</h2>
        <p className="mt-2 text-white/75">
          {hasToday ? "Today's video is set." : "No video for today yet. Save one to include it in scheduled morning texts."}
        </p>
        <div className="mt-4"><VideoForm today={today} /></div>
        <ul className="mt-6 divide-y divide-white/10 border-y border-white/10">
          {(videos.data ?? []).map((v) => (
            <li className="flex items-center justify-between gap-4 py-3 text-sm" key={v.video_date}>
              <span className="font-semibold">{formatDate(v.video_date)}</span>
              <span className="truncate text-white/75">{v.title ?? "Untitled"}</span>
              <a className="shrink-0 underline" href={`https://youtu.be/${v.youtube_id}`} rel="noreferrer" target="_blank">Open</a>
            </li>
          ))}
          {(videos.data ?? []).length === 0 ? <li className="py-3 text-sm text-white/70">No videos yet.</li> : null}
        </ul>
      </section>

      <section className="mt-12 grid gap-10 sm:grid-cols-2">
        <div>
          <h2 className="text-xl font-semibold">Signups by habit</h2>
          <ul className="mt-4 grid gap-2 text-sm">
            {[...habitCounts.entries()].sort((a, b) => b[1] - a[1]).map(([slug, count]) => (
              <li className="flex justify-between border-b border-white/10 pb-2" key={slug}>
                <span>{getHabit(slug)?.name ?? slug}</span>
                <span className="tabular-nums">{count}</span>
              </li>
            ))}
            {habitCounts.size === 0 ? <li className="text-white/70">No signups yet.</li> : null}
          </ul>
        </div>
        <div>
          <h2 className="text-xl font-semibold">Typed &quot;Other&quot; habits</h2>
          <p className="mt-2 text-sm text-white/70">When one shows up often, it&apos;s a candidate for habit 11.</p>
          <ul className="mt-4 grid gap-2 text-sm">
            {(customHabits.data ?? []).map((c) => (
              <li className="flex justify-between border-b border-white/10 pb-2" key={c.habit}>
                <span>{c.habit}</span>
                <span className="tabular-nums">{c.signups}</span>
              </li>
            ))}
            {(customHabits.data ?? []).length === 0 ? <li className="text-white/70">None yet.</li> : null}
          </ul>
        </div>
      </section>
    </PageShell>
  );
}
