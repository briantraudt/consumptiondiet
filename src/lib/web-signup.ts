// The website form: first name, mobile number, and what they want to quit.
// It saves the person, then sends one text. Nothing more is sent unless they reply.

import { enrollmentReady } from "./config";
import { liveEnrollment, type UserRow } from "./core";
import { db } from "./db";
import { isPilotHabit } from "./habits";
import { ageOn } from "./parse";
import { isValidDate, localNow } from "./time";
import { normalizeUsPhone } from "./inbound";

/** A ceiling on first texts triggered by the form, so it can't be used to flood numbers. */
export const WEB_TEXTS_PER_HOUR = 60;
export const WEB_CONSENT_VERSION = "2026-12-29-annual-v1";

export function validWebOptIn(user: UserRow): boolean {
  return Boolean(user.age_confirmed_at && !user.age_gate_failed_at && !user.sms_opted_out_at &&
    user.sms_web_opt_in_at && user.sms_web_opt_in_version === WEB_CONSENT_VERSION &&
    isPilotHabit(String(user.convo_data?.habit ?? "")));
}

export type WebSignupInput = {
  firstName?: unknown;
  phone?: unknown;
  habit?: unknown;
  birthDate?: unknown;
  consent?: unknown;
  /** Hidden field. People leave it empty; bots fill it in. */
  website?: unknown;
};

export type WebSignupResult =
  | { status: "texted" | "waitlist" | "already_texted" | "already_enrolled" }
  | { status: "invalid"; message: string }
  | { status: "referral"; message: string; helpline: string };

export async function webTextsLastHour(now: Date): Promise<number> {
  const since = new Date(now.getTime() - 3_600_000).toISOString();
  const { count } = await db()
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("direction", "out")
    .eq("kind", "onboarding")
    .gte("created_at", since);
  return count ?? 0;
}

export async function webSignup(input: WebSignupInput, now: Date = new Date()): Promise<WebSignupResult> {
  if (typeof input.website === "string" && input.website.trim()) {
    return { status: "waitlist" }; // a bot; pretend it worked and save nothing
  }

  const firstName = typeof input.firstName === "string"
    ? input.firstName.trim().split(/\s+/)[0].replace(/[^\p{L}'-]/gu, "").slice(0, 20)
    : "";
  if (!firstName) return { status: "invalid", message: "Please enter your first name." };

  const phone = typeof input.phone === "string" ? normalizeUsPhone(input.phone) : null;
  if (!phone) return { status: "invalid", message: "Please enter a valid US mobile number." };

  const birthDate = typeof input.birthDate === "string" ? input.birthDate : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !isValidDate(birthDate)) {
    return { status: "invalid", message: "Enter a valid date of birth." };
  }
  const age = ageOn(birthDate, localNow(now, "Pacific/Honolulu").date);
  if (age < 0 || age > 120) return { status: "invalid", message: "Enter a valid date of birth." };
  if (age < 18) return { status: "invalid", message: "Consumption Diet is for adults 18 and over." };

  if (input.consent !== true) {
    return { status: "invalid", message: "Please check the box to opt in to the SMS challenge." };
  }

  const habit = typeof input.habit === "string" ? input.habit : "";
  if (!isPilotHabit(habit)) {
    return { status: "invalid", message: "Please choose one of the currently available challenges." };
  }

  const supabase = db();
  const { data: existing } = await supabase.from("users").select("*").eq("phone", phone).limit(1);
  let user = existing?.[0] as UserRow | undefined;

  if (user?.sms_opted_out_at) {
    return { status: "invalid", message: "This number opted out of our texts. Text START to our number first, then sign up again." };
  }
  if (user && (await liveEnrollment(user.id))) return { status: "already_enrolled" };
  if (user?.age_gate_failed_at) return { status: "invalid", message: "Consumption Diet is for adults 18 and over." };

  // Already partway through signing up by text: don't text them again from the form.
  const midSignup = Boolean(user?.convo_state?.startsWith("ob_") && validWebOptIn(user));
  if (midSignup) return { status: "already_texted" };
  if (user?.convo_state === "web_pending" && validWebOptIn(user)) {
    if (!enrollmentReady() || (await webTextsLastHour(now)) >= WEB_TEXTS_PER_HOUR) return { status: "waitlist" };
    const { startFromWeb } = await import("./conversation");
    return { status: (await startFromWeb(user)) ? "texted" : "already_texted" };
  }

  const values = {
    first_name: firstName,
    convo_state: "web_pending",
    convo_data: { habit, custom: null },
    age_confirmed_at: now.toISOString(),
    over_21: age >= 21,
    sms_web_opt_in_at: now.toISOString(),
    sms_web_opt_in_version: WEB_CONSENT_VERSION,
  };
  if (user) {
    const stateMatch = supabase.from("users").update(values).eq("id", user.id).is("sms_opted_out_at", null);
    const { data: updated, error } = await (user.convo_state === null ? stateMatch.is("convo_state", null) : stateMatch.eq("convo_state", user.convo_state)).select("id");
    if (error) throw new Error("Could not save signup.");
    if (!updated?.length) return { status: "already_texted" };
    user = { ...user, ...values } as UserRow;
  } else {
    const { data: created, error } = await supabase.from("users").insert({ phone, ...values }).select("*").single();
    if (error) throw new Error(`Could not save signup: ${error.message}`);
    user = created as UserRow;
  }

  if (!enrollmentReady() || (await webTextsLastHour(now)) >= WEB_TEXTS_PER_HOUR) return { status: "waitlist" };

  const { startFromWeb } = await import("./conversation");
  return { status: (await startFromWeb(user)) ? "texted" : "already_texted" };
}
