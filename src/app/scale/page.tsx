import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { smsNumber } from "@/lib/config";
import { sessionCode, withingsEnabled } from "@/lib/withings-api";
import { connectionForUser } from "@/lib/withings-store";
import { browserScaleSession } from "@/lib/withings-web";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {title:"Private scale | Consumption Diet",robots:{index:false,follow:false},referrer:"no-referrer"};
const primary = "inline-flex min-h-12 items-center justify-center rounded-sm bg-[#2f7d24] px-5 font-semibold text-white hover:bg-[#25651c]";
const secondary = "inline-flex min-h-12 items-center justify-center rounded-sm border border-white/30 px-5 font-semibold text-white";
const statuses: Record<string,string> = {
  connected:"Account connected. The first sync may take a moment.", synced:"Readings refreshed.", busy:"A sync is running. Refresh shortly.",
  disconnected:"Scale disconnected and readings removed.", verify:"Verify your enrolled phone to continue.", canceled:"Connection canceled.",
  consent:"Please confirm that you want to connect.", confirm:"Confirm removal first.", unavailable:"Scale connection is not configured yet.",
  error:"Could not complete that action. Please try again or contact support.",
};
export default async function ScalePage({searchParams}:{searchParams:Promise<{status?:string}>}) {
  const {status} = await searchParams;
  const number = smsNumber();
  const enabled = withingsEnabled() && Boolean(number);
  const {token,session} = enabled ? await browserScaleSession() : {token:"",session:null};
  const connection = session?.user_id ? await connectionForUser(session.user_id) : null;
  const cutoff = new Date().getTime()-30*86400000;
  const readings = (connection?.readings ?? []).filter(r=>Date.parse(r.at)>=cutoff);
  return <PageShell>
    <h1 className="text-4xl font-semibold">Connected scale</h1>
    <p className="mt-3 leading-7 text-white/80">An optional, private record of your Withings measurements. Your weight does not determine challenge success, payments or rewards.</p>
    {typeof status === "string" && Object.hasOwn(statuses,status) && <p role="status" className="mt-5 rounded-sm border border-white/20 p-3 text-sm">{statuses[status]}</p>}
    {!enabled ? <div className="mt-8 rounded-sm border border-white/15 bg-white/5 p-5">
      <h2 className="text-xl font-semibold">Not available yet</h2><p className="mt-2 text-white/75">The Withings connection is being prepared.</p>
    </div> : !session ? <div className="mt-8 grid gap-4 rounded-sm border border-white/15 bg-white/5 p-5">
      <h2 className="text-xl font-semibold">Verify your phone</h2>
      <p className="text-white/75">Use the mobile number enrolled in your challenge to access your private scale record.</p>
      <form action="/api/withings/session" method="post"><input type="hidden" name="action" value="start"/><button className={primary}>Get verification code</button></form>
    </div> : !session.user_id ? <div className="mt-8 grid gap-4 rounded-sm border border-white/15 bg-white/5 p-5">
      <h2 className="text-xl font-semibold">Send this text</h2>
      <p className="text-white/75">From your enrolled phone, text the following code to {number?.display}. It expires in 10 minutes.</p>
      <p className="break-all rounded-sm bg-black/20 p-4 text-lg font-semibold tabular-nums">SCALE {sessionCode(token)}</p>
      <a className={primary} href={"sms:"+number?.e164+"?body="+encodeURIComponent("SCALE "+sessionCode(token))}>Open text message</a>
      <a className={secondary} href="/scale">I&apos;ve sent the text — continue</a>
    </div> : !connection ? <form action="/api/withings/connect" method="post" className="mt-8 grid gap-4 rounded-sm border border-white/15 bg-white/5 p-5">
      <h2 className="text-xl font-semibold">Connect Withings</h2>
      <p className="text-sm leading-6 text-white/75">Set up your Wi-Fi scale in the Withings app first. We only retrieve weight readings from the time you connect, display up to 30 days of readings, and never share them with your coach, accountability partner or public result page.</p>
      <label className="flex items-start gap-3 text-sm"><input required name="consent" type="checkbox" value="yes" className="mt-1 size-5 shrink-0"/>I choose to connect my Withings account and understand I can disconnect and erase these readings at any time.</label>
      <button className={primary}>Connect with Withings</button>
    </form> : <section className="mt-8 grid gap-5">
      <div className="rounded-sm border border-white/15 bg-white/5 p-5">
        <p className="text-sm font-semibold text-[#82d572]">Withings connected</p>
        <h2 className="mt-2 text-xl font-semibold">{connection.sync_state==="error"?"Sync needs attention":connection.webhook_ready?"Automatic sync":"Automatic sync pending"}</h2>
        <p className="mt-2 text-sm text-white/75">{connection.last_sync_at?"Last synced "+new Date(connection.last_sync_at).toISOString().slice(0,16).replace("T"," ")+" UTC":"No successful sync yet."}</p>
        <form action="/api/withings/sync" method="post" className="mt-4"><button className={secondary}>Sync now</button></form>
      </div>
      <div><h2 className="text-xl font-semibold">Recent readings</h2>
        <p className="mt-2 text-sm text-white/70">Optional information only. Device-reported readings are not identity verification.</p>
        {readings.length ? <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
          {readings.slice(0,30).map(r=><li className="flex justify-between gap-3 py-3 text-sm" key={r.id}><span>{r.at.slice(0,10)} · {r.source==="device"?"Device-reported":"Other Withings entry"}</span><strong className="tabular-nums">{(r.kg*2.2046226218).toFixed(1)} lb</strong></li>)}
        </ul> : <p className="mt-3 text-white/70">No new readings yet.</p>}
      </div>
      <form action="/api/withings/disconnect" method="post" className="grid gap-3 rounded-sm border border-white/15 p-4">
        <h2 className="font-semibold">Disconnect scale</h2><label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" required value="yes" className="mt-1 size-5 shrink-0"/>Stop syncing and remove all stored measurements from Consumption Diet.</label>
        <button className={secondary}>Disconnect and erase</button>
        <p className="text-xs text-white/65">You may also revoke access in your Withings account.</p>
      </form>
    </section>}
    {session && <form action="/api/withings/session" method="post" className="mt-6"><input name="action" value="logout" type="hidden"/><button className="min-h-11 text-sm underline">Close private session</button></form>}
    <Link href="/privacy" className="mt-6 block text-sm underline">Privacy information</Link>
  </PageShell>;
}
