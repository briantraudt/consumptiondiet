"use client";
import { PrivateVideoUpload } from "./private-video-upload";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Participant = { id: string; name: string; phoneEnd: string; status: string; day: number; flag: string | null };
type Planned = { send_date: string; scope_key: string; note: string | null; youtube_id: string | null; video_path?: string | null };
const field = "min-h-12 w-full rounded-sm border border-white/20 bg-white px-3 text-[#061f34] focus:outline-none focus:ring-2 focus:ring-[#4aa23a]";
const button = "min-h-12 rounded-sm bg-[#2f7d24] px-5 font-semibold text-white disabled:opacity-50";

export function FounderOutreach({ today, tomorrow, participants, planned }: { today: string; tomorrow: string; participants: Participant[]; planned: Planned[] }) {
  const router = useRouter();
  const [scope, setScope] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [date, setDate] = useState(tomorrow);
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const [videoPath,setVideoPath]=useState("");
  const [uploading,setUploading]=useState(false);
  const [immediate,setImmediate]=useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [failed, setFailed] = useState(false);
  const audience = scope === "all" ? "All eligible participants" : scope === "selected" ? `${selected.length} selected participants` : participants.find(p => p.id === scope)?.name ?? "Selected participant";
  const validSelection = scope !== "selected" || selected.length > 0;
  const canSendNow = scope !== "all" && scope !== "selected";
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit(false);
  }
  async function submit(remove: boolean) {
    if (!confirmed || busy || uploading || !validSelection) return;
    setBusy(true); setMessage(""); setFailed(false);
    try {
      const response = await fetch(immediate && !remove ? "/api/admin/founder/send" : "/api/admin/founder", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, scope, ...(scope === "selected" ? { selected } : {}), note, url, videoPath, confirm: confirmed, remove }),
      });
      const result = await response.json() as { message?: string };
      setFailed(!response.ok); setMessage(result.message ?? "Unable to save.");
      if (response.ok) { setConfirmed(false); if (immediate && !remove) { setNote(""); setVideoPath(""); } router.refresh(); }
    } catch { setFailed(true); setMessage("Connection failed. Check the schedule before trying again."); }
    finally { setBusy(false); }
  }
  function edit(item: Planned) {
    setScope(item.scope_key); setSelected([]); setDate(item.send_date); setNote(item.note ?? "");
    setUrl(item.youtube_id ? "https://youtu.be/" + item.youtube_id : "");setVideoPath(item.video_path??"");setImmediate(false); setConfirmed(false);
  }
  return (
    <section className="mt-12 space-y-6" aria-labelledby="founder-heading">
      <div><h2 id="founder-heading" className="text-2xl font-semibold">Daily video &amp; encouragement</h2>
      <p className="mt-2 text-sm text-white/75">Record a video or write a personal note for your participants. Daily prompts, evening check-ins and AI coaching continue automatically.</p></div>
      <form onSubmit={save} className="grid gap-4 rounded-sm border border-white/15 bg-white/5 p-5">
        <label className="grid gap-2 text-sm">Audience
          <select className={field} value={scope} disabled={busy || uploading} onChange={e => {setScope(e.target.value);setSelected([]);setRecipientSearch("");setImmediate(false);setConfirmed(false);}}>
            <option value="all">Everyone on an eligible challenge</option>
            <option value="selected">Select multiple participants</option>
            {participants.map(p => <option key={p.id} value={p.id}>{p.name} · ending {p.phoneEnd} · {p.status}</option>)}
          </select>
        </label>
        {scope === "selected" && <fieldset className="grid gap-2 rounded-sm border border-white/20 p-3" disabled={busy || uploading}>
          <legend className="px-1 text-sm font-semibold">Recipients ({selected.length} selected)</legend>
          <input aria-label="Find recipients" className={field} value={recipientSearch} onChange={e => setRecipientSearch(e.target.value)} placeholder="Name or last four digits" />
          <div className="max-h-60 overflow-y-auto">
            {participants.filter(p => (p.name + " " + p.phoneEnd).toLowerCase().includes(recipientSearch.toLowerCase())).map(p => <label key={p.id} className="flex min-h-11 items-center gap-3 border-b border-white/10 text-sm">
              <input type="checkbox" checked={selected.includes(p.id)} onChange={e => {setSelected(existing => e.target.checked ? [...existing,p.id] : existing.filter(id => id !== p.id));setConfirmed(false);}} />
              {p.name} · ending {p.phoneEnd} · {p.status}
            </label>)}
          </div>
        </fieldset>}
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" disabled={!canSendNow || busy || uploading} checked={immediate && canSendNow} onChange={e=>{setImmediate(e.target.checked);setUrl("");setConfirmed(false);}} />Send one extra message now (individual only; must have opted in).</label>
        <label className="grid gap-2 text-sm">Morning delivery date (participant&apos;s local time; already-sent texts cannot change)
          <input className={field} type="date" min={today} required={!immediate} value={date} disabled={immediate || busy || uploading} onChange={e => {setDate(e.target.value);setConfirmed(false);}} />
        </label>
        <label className="grid gap-2 text-sm">Personal note (optional, {note.length}/100)
          <textarea className={field + " py-3"} rows={3} maxLength={100} disabled={busy || uploading} placeholder="I'm rooting for you. Make today count." value={note} onChange={e => {setNote(e.target.value);setConfirmed(false);}} />
        </label>
        <PrivateVideoUpload disabled={busy} onUploaded={path=>{setVideoPath(path);setUrl("");setConfirmed(false);}} onBusy={value=>{setUploading(value);if(value)setConfirmed(false);}} />
        {videoPath && <button type="button" className="text-left underline" disabled={busy || uploading} onClick={()=>{setVideoPath("");setConfirmed(false);}}>Remove attached private video</button>}
        <label className="grid gap-2 text-sm">YouTube video link (optional)
          <input className={field} disabled={Boolean(videoPath)||immediate||uploading||busy} value={url} onChange={e => {setUrl(e.target.value);setConfirmed(false);}} placeholder="https://youtu.be/..." />
        </label>
        <p className="text-sm text-white/70">Keep notes and videos free of names, habits, health details and other private information. Uploaded videos require the enrolled phone to verify playback. Unlisted YouTube videos are not private; recipients can forward those links. Individual content takes priority over a group message that day.</p>
        <div className="rounded-sm border border-white/15 p-3 text-sm">
          <strong>Preview · {audience}</strong>
          <p className="mt-2 text-white/80">{immediate ? "From Brian:" : "Day X/30: [daily prompt]. Reply 1 if you’re in."}{!immediate && note ? " From Brian:" : ""}{note ? " " + note : ""}{url || videoPath ? " Video: [your link]" : ""}</p>
        </div>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={confirmed} disabled={busy || uploading || !validSelection} onChange={e => setConfirmed(e.target.checked)} />I confirm the audience and delivery mode. Messages already sent cannot be changed.</label>
        <div className="flex flex-wrap gap-3"><button className={button} disabled={busy || uploading || !validSelection || !confirmed || (!note.trim() && !url.trim() && !videoPath)} type="submit">{immediate?"Send now":"Save for morning"}</button>
          <button type="button" className="min-h-12 border border-white/30 px-4 disabled:opacity-50" disabled={busy || uploading || !validSelection || !confirmed || immediate} onClick={() => void submit(true)}>Remove scheduled content</button></div>
        <p className={failed ? "text-sm text-[#ffb4b4]" : "text-sm text-white"} role="status">{message}</p>
      </form>
      <div><h3 className="text-lg font-semibold">Scheduled content</h3>
        <p className="mt-1 text-sm text-white/70">Only future morning sends will use changes. The schedule is not a delivery receipt.</p>
        {planned.length === 0 ? <p className="mt-3 text-sm text-white/70">Nothing scheduled.</p> : <ul className="mt-3 divide-y divide-white/10">
          {planned.map(item => <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm" key={item.send_date + item.scope_key}><div><strong>{item.send_date} · {item.scope_key === "all" ? "Everyone" : participants.find(p => p.id === item.scope_key)?.name ?? "Individual"}</strong><p className="text-white/75">{item.note || "Video only"}{item.note && (item.youtube_id || item.video_path) ? " · Video" : ""}</p></div><button className="min-h-11 underline" type="button" disabled={busy || uploading} onClick={() => edit(item)}>Edit</button></li>)}
        </ul>}
      </div>
      <div><h3 className="text-lg font-semibold">Participants</h3><p className="mt-2 text-sm text-white/75">{participants.filter(p=>p.flag).length} may appreciate encouragement. Flags reflect check-ins only, not health or urgency.</p>
        <label className="mt-3 grid gap-2 text-sm">Find a participant<input className={field} value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or last four digits" /></label>
        <ul className="mt-3 divide-y divide-white/10">
          {participants.filter(p => (p.name + " " + p.phoneEnd).toLowerCase().includes(search.toLowerCase())).sort((a,b)=>Number(Boolean(b.flag))-Number(Boolean(a.flag))).map(p => <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm"><div><strong>{p.name} · {p.phoneEnd}</strong><p className="text-white/70">{p.status} · Day {p.day}</p>{p.flag && <p className="text-sm text-amber-200">{p.flag}</p>}</div><div className="flex flex-wrap gap-3"><Link className="inline-flex min-h-11 items-center underline" href={"/admin/participant/"+p.id}>Conversation</Link><button type="button" className="min-h-11 underline" disabled={busy || uploading} onClick={() => {setScope(p.id);setSelected([]);setImmediate(false);setConfirmed(false);document.getElementById("founder-heading")?.scrollIntoView({block:"start"});}}>Encourage</button></div></li>)}
        </ul>
        {!participants.length && <p className="mt-3 text-sm text-white/70">No eligible participants in the roster.</p>}
      </div>
    </section>
  );
}
