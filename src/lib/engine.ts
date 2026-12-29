// The scheduler tick and what happens when a payment arrives.
// Incoming texts are handled in conversation.ts.

import { appUrl, FREE_DAYS, smsReady, enrollmentReady } from "./config";
import {
  activePartner, claim, unclaim, countCheckIns, displayName, effectiveDay, ENROLLMENT_SELECT, LIVE_STATUSES,
  pauseEnrollment, payUrl, resumeEnrollment, resumeEnrollmentPlan, textPartner, textUser, type EnrollmentRow,
} from "./core";
import { db } from "./db";
import { founderMorning } from "./founder-message";
import { getFounderMessage, purgeFounderMessages } from "./founder-store";
import { dailyPrompt, safeDailyPrompt } from "./daily-prompts";
import { isPilotHabit } from "./habits";
import { WEB_CONSENT_VERSION, WEB_TEXTS_PER_HOUR, webTextsLastHour } from "./web-signup";
import { CHALLENGE_DAYS, dueSends, inWindow, type DueSend } from "./schedule";
import { startLabel, texts } from "./texts";
import { addDays, diffDays, localNow, timeToMinutes, type LocalNow } from "./time";

const USER_PAUSE_DAYS = 7;
const MESSAGE_RETENTION_DAYS = 90;

export function habitPhrase(e: { habit_slug: string; custom_habit: string | null }, phrase?: string): string {
  return e.custom_habit?.trim().toLowerCase() || phrase || "this habit";
}

async function getPrompt(e: EnrollmentRow, day: number): Promise<string> {
  const { data, error } = await db()
    .from("prompts")
    .select("habit_slug, body")
    .in("habit_slug", [e.habit_slug, "other"])
    .eq("day_number", day);
  if (error) throw new Error(`Could not load prompt: ${error.message}`);
  // Habit-specific database copy remains an editorial override. General database
  // copy remains an override for custom challenges only.
  const row = data?.find((p) => p.habit_slug === e.habit_slug);
  const prompt = safeDailyPrompt(row?.body) ?? dailyPrompt(e.habit_slug, day);
  if (!prompt) throw new Error(`No prompt for ${e.habit_slug} day ${day}.`);
  return prompt;
}

async function hasVideoFor(date: string): Promise<boolean> {
  const { count } = await db().from("videos").select("id", { count: "exact", head: true }).eq("video_date", date);
  return (count ?? 0) > 0;
}

export type TickSummary = { checked: number; sent: number; skipped: number; errors: string[] };

async function prepareDailyMessage(e: EnrollmentRow, due: DueSend, local: LocalNow): Promise<string> {
  let body: string;
  if (!e.paid_at && due.sendDate === e.trial_ends_on) {
    body = texts.freeWeekDone({ won: (await countCheckIns(e.id)).won, payUrl: payUrl(e) });
  } else if (due.dayNumber === CHALLENGE_DAYS) {
    body = texts.complete({ won: (await countCheckIns(e.id)).won, resultUrl: `${appUrl()}/r/${e.result_token}` });
  } else {
    const prompt = await getPrompt(e, due.dayNumber);
    const founder = await getFounderMessage(e.id, due.sendDate);
    body = founderMorning({
      day: due.dayNumber, prompt,
      videoUrl: (await hasVideoFor(local.date)) ? `${appUrl()}/watch` : null,
      missedYesterday: false,
    }, founder);
  }
  return body;
}

async function sendDue(e: EnrollmentRow, due: DueSend, local: LocalNow): Promise<void> {
  // Retry confirmed preparation failures, but never release a claim after attempting
  // provider delivery: an ambiguous response may still mean the text was sent.
  let body: string;
  try {
    body = await prepareDailyMessage(e, due, local);
  } catch (error) {
    await unclaim(e.id, due.kind, due.sendDate);
    throw error;
  }
  await textUser(e, "morning", body);
  // Optional and separately consented: at most one weekly update to the partner.
  if (local.weekday === 0 && due.dayNumber >= 2 && activePartner(e) &&
      (await claim(e.id, "partner_weekly", due.sendDate))) {
    const { won } = await countCheckIns(e.id);
    await textPartner(e, "partner_weekly", texts.partnerWeekly({
      firstName: displayName(e.users), won, day: due.dayNumber - 1,
    }));
  }
}

/** A paused challenge: come back after a week off, or remind once about payment. */
async function handlePaused(e: EnrollmentRow, local: LocalNow): Promise<void> {
  if (!e.paused_on) return;
  const pausedFor = diffDays(local.date, e.paused_on);
  const morning = timeToMinutes(e.users.morning_time);

  if (e.pause_reason === "user" && pausedFor >= USER_PAUSE_DAYS - 1 && inWindow(local.minutes, morning)) {
    const day = await resumeEnrollment(e, local.date);
    await textUser(e, "system", texts.resumed({ day, morning }));
    return;
  }
  if (e.pause_reason === "unpaid" && pausedFor === 0 && inWindow(local.minutes, morning)) {
    // Send a single recovery invitation only if day 7 had no reserved send.
    const {count} = await db().from("scheduled_sends").select("id", {count:"exact",head:true})
      .eq("enrollment_id", e.id).eq("kind","morning").eq("send_date", e.trial_ends_on);
    if (count === 0 && await claim(e.id, "pay_reminder", local.date)) {
      await textUser(e, "pay", texts.payReminder({ payUrl: payUrl(e), day: e.paused_day ?? FREE_DAYS + 1 }));
    }
    return;
  }
}

/** Runs every 15 minutes. Sends whatever is due and moves challenges through their stages. */
export async function runTick(now: Date = new Date()): Promise<TickSummary> {
  const summary: TickSummary = { checked: 0, sent: 0, skipped: 0, errors: [] };

  const { data, error } = await db().from("enrollments").select(ENROLLMENT_SELECT).in("status", LIVE_STATUSES);
  if (error) throw new Error(`Could not load enrollments: ${error.message}`);

  for (const e of (data ?? []) as EnrollmentRow[]) {
    summary.checked += 1;
    try {
      if (!smsReady() || e.users.sms_opted_out_at || !e.users.sms_consent_at || !isPilotHabit(e.habit_slug)) continue;
      const local = localNow(now, e.users.timezone);

      if (e.status === "paused") {
        await handlePaused(e, local);
        continue;
      }

      // The day someone comes back from a pause is quiet. Their saved day starts tomorrow.
      if (e.active_since === local.date) continue;

      const day = effectiveDay(e, local.date);
      if (e.status === "scheduled" && day >= 1) {
        await db().from("enrollments").update({ status: "active" }).eq("id", e.id);
      }
      if (day > CHALLENGE_DAYS && (day > CHALLENGE_DAYS + 1 || local.minutes >= timeToMinutes(e.users.morning_time))) {
        await db().from("enrollments").update({ status: "completed" }).eq("id", e.id);
        continue;
      }

      // The free week is over and nothing has been paid: stop the texts, keep their place.
      if (!e.paid_at && e.trial_ends_on && diffDays(local.date, e.trial_ends_on) > 0) {
        if (await pauseEnrollment(e, "unpaid", local.date, day)) {
          await handlePaused({ ...e, status: "paused", pause_reason: "unpaid", paused_on: local.date, paused_day: day }, local);
        }
        continue;
      }

      const morning = timeToMinutes(e.users.morning_time);
      const evening = timeToMinutes(e.users.evening_time);
      const due = dueSends(
        { startDate: e.start_date, offsetDays: e.offset_days, morningMinutes: morning, eveningMinutes: evening },
        local,
      );

      for (const item of due) {
        if (!(await claim(e.id, item.kind, item.sendDate))) {
          summary.skipped += 1;
          continue;
        }
        await sendDue(e, item, local);
        summary.sent += 1;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("tick: enrollment failed", { enrollmentId: e.id, message });
      summary.errors.push(`${e.id}: ${message}`);
    }
  }

  await textWaitingWebSignups(now, summary);
  await purgeOldMessages(now, summary);
  if (!(await purgeFounderMessages(now))) summary.errors.push("Founder content purge failed.");
  return summary;
}

/** Message text is erased 90 days after it was sent. The row stays so counts still work. */
async function purgeOldMessages(now: Date, summary: TickSummary): Promise<void> {
  const cutoff = new Date(now.getTime() - MESSAGE_RETENTION_DAYS * 86_400_000).toISOString();
  const { error } = await db().from("messages").update({ body: "" }).lt("created_at", cutoff).neq("body", "");
  if (error) {
    console.error("tick: message purge failed", error.message);
    summary.errors.push(`purge: ${error.message}`);
  }
}

/** Called when Stripe confirms payment. Safe to call twice. */
export async function recordPayment(
  enrollmentId: string,
  stripeCustomerId: string | null,
  now: Date = new Date(),
): Promise<boolean> {
  const dbClient = db();
  const payableStatuses = ["pending_payment", "scheduled", "active", "paused"];
  const { data, error } = await dbClient.from("enrollments").select(ENROLLMENT_SELECT)
    .eq("id", enrollmentId).in("status", payableStatuses).limit(1);
  if (error) throw new Error(`Could not load payment enrollment: ${error.message}`);
  const e = data?.[0] as EnrollmentRow | undefined;
  if (!e || e.paid_at) return false;

  const local = localNow(now, e.users.timezone);
  const morning = timeToMinutes(e.users.morning_time);
  const tomorrow = addDays(local.date, 1);
  const update: Record<string, unknown> = { paid_at: now.toISOString(), stripe_customer_id: stripeCustomerId };
  let message = texts.paid();

  if (e.status === "pending_payment") {
    const start = diffDays(e.start_date, tomorrow) >= 0 ? e.start_date : tomorrow;
    Object.assign(update, { status: "scheduled", start_date: start });
    message = texts.paidStart({ startLabel: startLabel(start, tomorrow), morning });
  } else if (e.status === "paused" && e.pause_reason === "unpaid") {
    const plan = resumeEnrollmentPlan(e, local.date);
    Object.assign(update, plan.update);
    message = texts.paidResumed({ day: plan.nextDay, morning });
  }

  // Payment and the associated program transition are one atomic database update.
  // Compare the previously read state so a simultaneous pause/resume cannot be lost.
  let query = dbClient.from("enrollments").update(update).eq("id", e.id)
    .is("paid_at", null).eq("status", e.status).eq("offset_days", e.offset_days).eq("start_date", e.start_date);
  query = e.pause_reason ? query.eq("pause_reason", e.pause_reason) : query.is("pause_reason", null);
  query = e.paused_on ? query.eq("paused_on", e.paused_on) : query.is("paused_on", null);
  const result = await query.select("id");
  if (result.error) throw new Error(`Could not record payment: ${result.error.message}`);
  if (!result.data?.length) {
    // A duplicate webhook is harmless; otherwise return a retryable error to Stripe.
    const current = await dbClient.from("enrollments").select("paid_at,status").eq("id", e.id).maybeSingle();
    if (current.error) throw new Error(`Could not recheck payment: ${current.error.message}`);
    if (current.data?.paid_at) return false;
    throw new Error("Enrollment changed during payment; retry payment confirmation.");
  }
  try {
    await textUser(e, "pay", message);
  } catch (err) {
    console.error("payment text failed", { enrollmentId: e.id, message: err instanceof Error ? err.message : err });
  }
  return true;
}

/**
 * People who signed up on the website before texting was switched on, or while
 * the hourly limit was reached. They get their first text during the day.
 */
async function textWaitingWebSignups(now: Date, summary: TickSummary): Promise<void> {
  if (!enrollmentReady()) return;
  const central = localNow(now, "America/Chicago").minutes;
  if (central < 10 * 60 || central >= 19 * 60) return;

  try {
    const room = WEB_TEXTS_PER_HOUR - (await webTextsLastHour(now));
    if (room <= 0) return;
    const { data, error } = await db()
      .from("users")
      .select("*")
      .eq("convo_state", "web_pending")
      .eq("sms_web_opt_in_version", WEB_CONSENT_VERSION)
      .not("age_confirmed_at", "is", null)
      .is("sms_opted_out_at", null)
      .order("created_at", { ascending: true })
      .limit(Math.min(room, 20));
    if (error) throw new Error(error.message);
    // Imported here because conversation.ts imports this file.
    const { startFromWeb } = await import("./conversation");
    for (const user of (data ?? []) as EnrollmentRow["users"][]) {
      if (await startFromWeb(user)) summary.sent += 1;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("tick: waiting web signups failed", message);
    summary.errors.push(`web signups: ${message}`);
  }
}
