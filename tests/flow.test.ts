// Whole conversations, run against an in-memory database with texting and the AI coach faked.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "./fake-db";

const state = vi.hoisted(() => ({
  db: null as unknown as import("./fake-db").FakeDb,
  sent: [] as Array<{ to: string; body: string }>,
  coachSays: "Take a short walk and text me after." as string | Error,
  smsFailure: false,
}));

vi.mock("@/lib/db", () => ({ db: () => state.db }));
vi.mock("@/lib/twilio", () => ({
  sendSms: async (to: string, body: string) => {
    if (state.smsFailure) throw new Error("ambiguous provider failure");
    state.sent.push({ to, body });
    return `SM-out-${state.sent.length}`;
  },
}));
vi.mock("@/lib/coach", () => ({
  coachReply: async () => {
    if (state.coachSays instanceof Error) throw state.coachSays;
    return state.coachSays;
  },
}));
vi.mock("@/lib/custom-habit", async () => {
  const { classifyCustomHabit } = await import("@/lib/habits");
  return { checkCustomHabit: async (text: string) => classifyCustomHabit(text) };
});

import { handleInbound } from "@/lib/conversation";
import { liveEnrollment, pauseEnrollment, type EnrollmentRow } from "@/lib/core";
import { sendFounderExtra } from "@/lib/founder-extra";
import { recordPayment, runTick } from "@/lib/engine";
import { namesSensitiveHabit } from "@/lib/parse";
import { webSignup, WEB_TEXTS_PER_HOUR } from "@/lib/web-signup";

const ME = "+15125550101";
const FRIEND = "+15125550202";
let sidCounter = 0;

/** Central time on a date in January 2027 (UTC-6). */
function at(date: string, time: string): Date {
  return new Date(`${date}T${time}:00-06:00`);
}

async function text(from: string, body: string, when: Date): Promise<string[]> {
  state.db.now = when;
  const before = state.sent.length;
  sidCounter += 1;
  await handleInbound(from, body, `SM-in-${sidCounter}`, when);
  return state.sent.slice(before).filter((m) => m.to === from).map((m) => m.body);
}

async function tick(when: Date): Promise<string[]> {
  state.db.now = when;
  const before = state.sent.length;
  const summary = await runTick(when);
  expect(summary.errors).toEqual([]);
  return state.sent.slice(before).map((m) => `${m.to === ME ? "me" : "friend"}: ${m.body}`);
}

function enrollment() {
  return state.db.tables.enrollments[0] as Record<string, unknown>;
}

const signupForm = { firstName: "Sam", phone: ME, habit: "social-media", birthDate: "1988-04-12", consent: true };

async function startSignup(t: Date, habit = "social-media") {
  state.db.now = t;
  expect(await webSignup({ ...signupForm, habit }, t)).toEqual({ status: "texted" });
}

/** Sign up on Dec 31 for a Jan 1 start, texts at 7am and 8pm Central. */
async function signUp(habit = "social-media"): Promise<void> {
  const t = at("2026-12-31", "14:15");
  await startSignup(t, habit);
  await text(ME, "YES", t);
  await text(ME, "2:15pm", t);
  await text(ME, "7am", t);
  await text(ME, "YES", t);
}

beforeEach(() => {
  state.db = new FakeDb();
  state.sent = [];
  state.smsFailure = false;
  state.coachSays = "Take a short walk and text me after.";
  process.env.SMS_PROGRAM_ENABLED = "true";
  process.env.TWILIO_FROM_NUMBER = "+15125550100";
  process.env.TWILIO_ACCOUNT_SID = "AC-test";
  process.env.TWILIO_AUTH_TOKEN = "test-token";
  process.env.STRIPE_SECRET_KEY = "sk_test_placeholder";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_placeholder";
  process.env.CRON_SECRET = "test-cron-secret";
  process.env.APP_URL = "https://www.consumptiondiet.com";
  delete process.env.LAUNCH_DATE;
  delete process.env.FOUNDER_OUTREACH_ENABLED;
});

describe("signing up by text after voluntary adult web opt-in", () => {
  it("keeps a new signup on the waitlist while checkout or scheduler is unconfigured", async () => {
    const t = at("2026-12-31", "14:15");
    delete process.env.STRIPE_WEBHOOK_SECRET;
    state.db.now = t;
    expect(await webSignup(signupForm, t)).toEqual({status:"waitlist"});
    expect(state.sent).toHaveLength(0);
    expect(state.db.tables.users[0].convo_state).toBe("web_pending");
    await tick(t);
    expect(state.sent).toHaveLength(0);
  });
  it("returns only a signup link for an unsolicited BEGIN and never enrolls", async () => {
    const t = at("2026-12-31", "14:15");
    expect((await text(ME, "BEGIN", t))[0]).toContain("/start");
    await text(ME, "YES", t);
    await text(ME, "7am", t);
    expect(state.db.tables.enrollments).toHaveLength(0);
    expect(await tick(at("2027-01-01", "07:00"))).toEqual([]);
  });
  it("creates an enrollment only after both YES replies", async () => {
    const t = at("2026-12-31", "14:15");
    await startSignup(t);
    expect(state.sent).toHaveLength(1);
    expect(state.sent[0].body).toContain("Reply YES");
    expect((await text(ME, "7am", t))[0]).toContain("Reply YES");
    expect((await text(ME, "YES", t))[0]).toContain("What time is it for you right now?");
    expect((await text(ME, "not sure", t))[0]).toContain("What time is it for you right now?");
    expect((await text(ME, "2:15pm", t))[0]).toContain("When do you want your daily text?");
    const consent = (await text(ME, "7am", t))[0];
    expect(consent).toContain("Daily text at 7:00 AM, starting tomorrow");
    expect(consent).toContain("First 7 days free");
    expect((await text(ME, "okay", t))[0]).toContain("Reply YES to start");
    expect(await tick(at("2027-01-01", "07:00"))).toEqual([]);
    expect(state.db.tables.enrollments).toHaveLength(0);
    const welcome = (await text(ME, "YES", t))[0];
    expect(welcome).toContain("You're in. Day 1 comes tomorrow at 7:00 AM");
    expect(enrollment()).toMatchObject({ habit_slug: "social-media", status: "scheduled", start_date: "2027-01-01", trial_ends_on: "2027-01-07" });
    expect(state.db.tables.users[0]).toMatchObject({ timezone: "America/Chicago", morning_time: "07:00", evening_time: "07:00", over_21: true, convo_state: null });
    expect(state.db.tables.users[0].sms_consent_at).toBeTruthy();
  });
  it("lets them choose a later start date", async () => {
    const t = at("2026-12-31", "14:15");
    await startSignup(t);
    await text(ME, "YES", t);
    await text(ME, "2:15pm", t);
    expect((await text(ME, "6:30am 1/5", t))[0]).toContain("starting January 5");
    await text(ME, "YES", t);
    expect(enrollment()).toMatchObject({ start_date: "2027-01-05", trial_ends_on: "2027-01-11" });
  });
  it("blocks stale onboarding without a new web opt-in", async () => {
    const t = at("2026-12-31", "14:15");
    state.db.tables.users.push(state.db.newRow("users", { phone: ME, convo_state: "ob_consent", age_confirmed_at: t.toISOString(), convo_data: { habit: "alcohol", morning: 420, evening: 1200, startDate: "2027-01-01" } }));
    expect((await text(ME, "YES", t))[0]).toContain("/start");
    expect(state.db.tables.enrollments).toHaveLength(0);
  });
  it("provides branded HELP without duplicating carrier-handled HELP", async () => {
    const t = at("2026-12-31", "14:15");
    expect((await text(ME, "HELP", t))[0]).toContain("hello@consumptiondiet.com");
    const count = state.sent.length;
    await handleInbound(ME, "HELP", "SM-carrier-help", t, true);
    expect(state.sent).toHaveLength(count);
  });
  it("asks a returning person to pay before a second challenge starts", async () => {
    await signUp();
    enrollment().status = "completed";
    const t = at("2027-02-10", "14:15");
    await startSignup(t, "shopping");
    await text(ME, "YES", t);
    await text(ME, "2:15pm", t);
    expect((await text(ME, "7am", t))[0]).toContain("365 days is $12");
    expect((await text(ME, "YES", t))[0]).toContain("/pay/");
    const second = state.db.tables.enrollments[1];
    expect(second).toMatchObject({ status: "pending_payment", trial_ends_on: null });
    await recordPayment(second.id as string, null, at("2027-02-12", "09:00"));
    expect(second).toMatchObject({ status: "scheduled", start_date: "2027-02-13" });
  });
});

describe("the daily loop", () => {
  it("prefers a safe habit-specific editorial override", async () => {
    expect(enrollment().habit_slug).toBe("social-media");
    state.db.tables.prompts.push({ habit_slug: "social-media", day_number: 1, body: "Make a plan for a quiet morning." });
    expect(await tick(at("2027-01-01", "07:00"))).toEqual(["me: Day 1/365: Make a plan for a quiet morning. Reply Y/N today."]);
  });

  it("falls back to curated content for a sensitive override", async () => {
    expect(enrollment().habit_slug).toBe("social-media");
    state.db.tables.prompts.push({ habit_slug: "social-media", day_number: 1, body: "Avoid alcohol today." });
    expect(await tick(at("2027-01-01", "07:00"))).toEqual(["me: Day 1/365: Pick one reason you want your attention back. Write it down where you'll see it tomorrow. Reply Y/N today."]);
  });

  beforeEach(() => signUp());

  it("sends the morning prompt once, at the chosen time", async () => {
    expect(await tick(at("2027-01-01", "06:45"))).toEqual([]);
    const morning = await tick(at("2027-01-01", "07:00"));
    expect(morning).toEqual(["me: Day 1/365: Pick one reason you want your attention back. Write it down where you'll see it tomorrow. Reply Y/N today."]);
    expect(await tick(at("2027-01-01", "07:15"))).toEqual([]);
    expect(enrollment().status).toBe("active");
  });

  it("retries a failed prompt lookup without reserving the day permanently", async () => {
    state.db.failNextReadOf = "prompts";
    const first = await runTick(at("2027-01-01", "07:00"));
    expect(first.errors).toHaveLength(1);
    expect(state.db.tables.scheduled_sends).toHaveLength(0);
    expect(await tick(at("2027-01-01", "07:15"))).toHaveLength(1);
    expect(await tick(at("2027-01-01", "07:30"))).toEqual([]);
  });

  it("keeps the daily claim after an ambiguous provider error to prevent duplicate sends", async () => {
    state.smsFailure = true;
    const first = await runTick(at("2027-01-01", "07:00"));
    expect(first.errors).toHaveLength(1);
    expect(state.db.tables.scheduled_sends).toHaveLength(1);
    state.smsFailure = false;
    expect(await tick(at("2027-01-01", "07:15"))).toEqual([]);
  });

  it("rejects an undeliverable late time and sends once at the latest supported time", async () => {
    expect((await text(ME, "TIME 11:50pm", at("2027-01-01", "12:00")))[0]).toContain("11:30pm");
    expect((await text(ME, "TIME 11:30pm", at("2027-01-01", "12:01")))[0]).toContain("11:30 PM");
    expect(await tick(at("2027-01-01", "23:15"))).toEqual([]);
    expect(await tick(at("2027-01-01", "23:30"))).toHaveLength(1);
    expect(await tick(at("2027-01-01", "23:45"))).toEqual([]);
  });

  it("records Y/N without a second outgoing routine message", async () => {
    await tick(at("2027-01-01", "07:00"));
    expect(await text(ME, "Y", at("2027-01-01", "20:05"))).toEqual([]);
    expect(state.db.tables.check_ins[0]).toMatchObject({ day_number: 1, won: true });
    expect(await text(ME, "N", at("2027-01-01", "20:06"))).toEqual([]);
    expect(state.db.tables.check_ins).toHaveLength(1);
    expect(state.db.tables.check_ins[0].won).toBe(false);
  });

  it("records a win and a slip without resetting anything", async () => {
    await tick(at("2027-01-01", "07:00"));
    expect(await text(ME, "Y", at("2027-01-01", "20:05"))).toEqual([]);
    await tick(at("2027-01-02", "07:00"));
    expect(await text(ME, "N", at("2027-01-02", "20:30"))).toEqual([]);
    expect(state.db.tables.check_ins.map((c) => [c.day_number, c.won])).toEqual([[1, true], [2, false]]);
  });

  it("counts a late-night answer for the day it was asked about", async () => {
    await tick(at("2027-01-01", "07:00"));
    await text(ME, "yes", at("2027-01-02", "00:20"));
    expect(state.db.tables.check_ins[0]).toMatchObject({ day: "2027-01-01", day_number: 1, won: true });
  });

  it("sends Y to the coach when no check-in is waiting", async () => {
    expect(await text(ME, "Y", at("2027-01-01", "10:00"))).toEqual(["Take a short walk and text me after."]);
    expect(state.db.tables.check_ins).toHaveLength(0);
  });

  it("answers URGE with a fixed plan and everything else with the coach", async () => {
    expect((await text(ME, "URGE", at("2027-01-01", "15:00")))[0]).toContain("10-minute timer");
    expect(await text(ME, "rough day at work", at("2027-01-01", "15:05"))).toEqual(["Take a short walk and text me after."]);
  });

  it("falls back to a fixed reply when the coach fails or names the habit", async () => {
    state.coachSays = new Error("Coach reply named a habit.");
    expect((await text(ME, "this is hard", at("2027-01-01", "15:00")))[0]).toContain("I can't reply right now");
  });

  it("logs a slip any time with SLIP, and shows progress with STATS", async () => {
    await tick(at("2027-01-01", "07:00"));
    expect(await text(ME, "slip", at("2027-01-01", "13:00"))).toEqual([]);
    expect(await text(ME, "STATS", at("2027-01-01", "13:05"))).toEqual(["Day 1 of 365. 0 won, 1 slipped. You're still in it."]);
  });

  it("changes text times with TIME", async () => {
    expect(await text(ME, "TIME 6am", at("2027-01-01", "12:00"))).toEqual([
      "Done. Daily text at 6:00 AM.",
    ]);
    expect(await tick(at("2027-01-02", "06:00"))).toHaveLength(1);
  });

  it("routes crisis wording to 988 and never to the coach", async () => {
    const reply = (await text(ME, "honestly I want to kill myself", at("2027-01-01", "23:00")))[0];
    expect(reply).toContain("988");
    expect(reply).not.toContain("walk");
  });

  it("delivers only one scheduled text per day through day 365, including the final result link", async () => {
    enrollment().paid_at = "2027-01-01T00:00:00Z";
    for (let day = 1; day <= 365; day++) {
      const date = new Date(Date.UTC(2027, 0, day)).toISOString().slice(0, 10);
      const morning = await tick(at(date, "07:00"));
      // Simulate via date-aware local noon for DST: UTC offsets differ in summer.
      let sent = morning;
      if (!sent.length) sent = await tick(at(date, "08:00"));
      expect(sent).toHaveLength(1);
      expect(sent[0]).toContain(`Day ${day}/365`);
      expect(sent[0].slice(4).length).toBeLessThanOrEqual(160);
      expect(await tick(at(date, "08:15"))).toEqual([]);
      expect(await tick(at(date, "20:00"))).toEqual([]);
      if (day === 365) expect(sent[0]).toContain("/r/");
    }
    expect(await text(ME, "Y", at("2027-12-31", "20:05"))).toEqual([]);
    expect(state.db.tables.check_ins.at(-1)).toMatchObject({ day_number: 365, won: true });
    expect(await tick(at("2028-01-01", "07:00"))).toEqual([]);
    expect(enrollment().status).toBe("completed");
  });
});

describe("the free week and payment", () => {
  beforeEach(() => signUp());

  it("uses the only scheduled text on day 7 for the annual payment invitation", async () => {
    const daily = await tick(at("2027-01-07", "07:00"));
    expect(daily).toHaveLength(1);
    expect(daily[0]).toContain("$12");
    expect(daily[0]).toContain(`/pay/${enrollment().result_token}`);
    expect(await tick(at("2027-01-07", "07:15"))).toEqual([]);
    expect(await tick(at("2027-01-07", "20:00"))).toEqual([]);
  });

  it("recovers the payment invitation after a day-7 preparation failure", async () => {
    state.db.failNextReadOf = "check_ins";
    const first = await runTick(at("2027-01-07", "07:00"));
    expect(first.errors).toHaveLength(1);
    expect(state.db.tables.scheduled_sends).toHaveLength(0);
    expect(await tick(at("2027-01-08", "07:00"))).toEqual([expect.stringContaining("/pay/")]);
    expect(await tick(at("2027-01-08", "07:15"))).toEqual([]);
  });

  it("pauses on day 8 if unpaid without a redundant message, and resumes after payment", async () => {
    await text(ME, "checking in", at("2027-01-07", "12:00"));
    await tick(at("2027-01-07", "07:00"));
    expect(await tick(at("2027-01-08", "00:15"))).toEqual([]);
    expect(enrollment()).toMatchObject({ status: "paused", pause_reason: "unpaid", paused_day: 8 });

    expect(await tick(at("2027-01-08", "07:00"))).toEqual([]);
    expect(await tick(at("2027-01-08", "07:15"))).toEqual([]);
    expect(await tick(at("2027-01-09", "07:00"))).toEqual([]);

    // They pay three days later. Day 8 comes the next morning.
    state.db.now = at("2027-01-11", "10:00");
    await recordPayment(enrollment().id as string, "cus_1", at("2027-01-11", "10:00"));
    expect(state.sent.at(-1)?.body).toBe("Payment received. Thank you. Day 8 comes tomorrow at 7:00 AM.");
    expect(enrollment()).toMatchObject({ status: "active", offset_days: 4 });
    expect(await tick(at("2027-01-11", "20:00"))).toEqual([]);
    expect((await tick(at("2027-01-12", "07:00")))[0]).toContain("Day 8/365");
  });

  it("keeps going without a gap when they pay during the free week", async () => {
    await recordPayment(enrollment().id as string, "cus_1", at("2027-01-05", "10:00"));
    expect(state.sent.at(-1)?.body).toBe("Payment received. Thank you. You're set through day 365.");
    await text(ME, "checking in", at("2027-01-07", "12:00"));
    expect(await tick(at("2027-01-07", "07:00"))).toHaveLength(1);
    expect((await tick(at("2027-01-08", "07:00")))[0]).toContain("Day 8/365");
  });

  it("retries a failed payment update without marking a paused participant paid permanently", async () => {
    await tick(at("2027-01-07", "07:00"));
    await tick(at("2027-01-08", "07:00"));
    state.db.failNextUpdateOf = "enrollments";
    await expect(recordPayment(enrollment().id as string, "cus_retry", at("2027-01-08", "10:00"))).rejects.toThrow("Could not record payment");
    expect(enrollment()).toMatchObject({ paid_at: null, status: "paused", pause_reason: "unpaid" });
    expect(await recordPayment(enrollment().id as string, "cus_retry", at("2027-01-08", "10:01"))).toBe(true);
    expect(enrollment()).toMatchObject({ status: "active", pause_reason: null });
    expect((await tick(at("2027-01-09", "07:00")))[0]).toContain("Day 8/365");
  });

  it("does not let a stale unpaid scheduler pause a newly paid enrollment", async () => {
    const before = await liveEnrollment(state.db.tables.users[0].id as string) as EnrollmentRow;
    await recordPayment(enrollment().id as string, "cus_race", at("2027-01-07", "23:55"));
    expect(await pauseEnrollment(before, "unpaid", "2027-01-08", 8)).toBe(false);
    expect(enrollment().status).toBe("scheduled");
    expect((await tick(at("2027-01-08", "07:00")))[0]).toContain("Day 8/365");
  });

  it("records a payment only once", async () => {
    expect(await recordPayment(enrollment().id as string, "cus_1", at("2027-01-05", "10:00"))).toBe(true);
    expect(await recordPayment(enrollment().id as string, "cus_1", at("2027-01-05", "10:01"))).toBe(false);
  });
});

describe("pausing, silence and coming back", () => {
  beforeEach(() => signUp());

  it("pauses for a week and comes back on the next day number", async () => {
    await tick(at("2027-01-03", "07:00"));
    expect((await text(ME, "PAUSE", at("2027-01-03", "09:00")))[0]).toContain("Day 4 is saved");
    expect(await tick(at("2027-01-03", "20:00"))).toEqual([]);
    expect(await tick(at("2027-01-05", "07:00"))).toEqual([]);

    expect(await text(ME, "RESUME", at("2027-01-06", "18:00"))).toEqual(["Welcome back. Day 4 comes tomorrow at 7:00 AM."]);
    expect(await tick(at("2027-01-06", "20:00"))).toEqual([]);
    expect((await tick(at("2027-01-07", "07:00")))[0]).toContain("Day 4/365");
    // The free week moves with the pause instead of being used up by it.
    expect(enrollment().trial_ends_on).toBe("2027-01-10");
  });

  it("comes back by itself after 7 days off, and doesn't mistake the break for silence", async () => {
    await text(ME, "PAUSE", at("2027-01-03", "09:00"));
    const back = await tick(at("2027-01-09", "07:00"));
    expect(back).toEqual(["me: Welcome back. Day 4 comes tomorrow at 7:00 AM."]);
    expect((await tick(at("2027-01-10", "07:00")))[0]).toContain("Day 4/365");
  });

  it("continues sending the paid daily text even if the participant does not check in", async () => {
    enrollment().paid_at = "2027-01-01T00:00:00Z";
    expect(await tick(at("2027-01-09", "07:00"))).toHaveLength(1);
    expect(await tick(at("2027-01-10", "07:00"))).toHaveLength(1);
    expect(enrollment().status).toBe("active");
  });
});

describe("accountability partner", () => {
  beforeEach(() => signUp());

  it("invites by a forwarded code, and the partner opts in from their own phone", async () => {
    const t = at("2027-01-01", "12:00");
    const invite = await text(ME, "PARTNER", t);
    expect(invite).toHaveLength(2);
    const code = invite[1].match(/PARTNER (\d{5})/)?.[1] as string;
    expect(invite[1]).toContain("to (512) 555-0100");
    // Nothing is ever sent to the friend until they text in themselves.
    expect(state.sent.filter((m) => m.to === FRIEND)).toHaveLength(0);

    expect(await text(ME, `PARTNER ${code}`, t)).toEqual([
      "That code is for your partner. Forward the invite so they can text it from their own phone.",
    ]);
    const joined = await text(FRIEND, `partner ${code}`, t);
    expect(joined[0]).toContain("you're now Sam's accountability partner");
    expect(joined[0]).toContain("Reply STOP to cancel");
    expect(state.sent.at(-1)).toEqual({ to: ME, body: "Your partner is in. They'll receive a weekly summary." });

    await tick(at("2027-01-01", "07:00"));
    await text(ME, "N", at("2027-01-01", "20:10"));
    await tick(at("2027-01-03", "07:00"));
    expect(state.sent.filter((m) => m.to === FRIEND).at(-1)?.body).toContain("Sunday update: Sam");
    expect(await tick(at("2027-01-03", "07:15"))).toEqual([]);
  });

  it("stops texting a partner who opts out", async () => {
    const t = at("2027-01-01", "12:00");
    const code = (await text(ME, "PARTNER", t))[1].match(/PARTNER (\d{5})/)?.[1] as string;
    await text(FRIEND, `PARTNER ${code}`, t);
    await text(FRIEND, "STOP", t);
    const before = state.sent.filter((m) => m.to === FRIEND).length;
    await tick(at("2027-01-01", "07:00"));
    await text(ME, "N", at("2027-01-01", "20:10"));
    expect(state.sent.filter((m) => m.to === FRIEND)).toHaveLength(before);
  });

  it("rejects a code that doesn't exist", async () => {
    expect(await text(FRIEND, "PARTNER 00000", at("2027-01-01", "12:00"))).toEqual([
      "That partner code didn't match. Ask them to send you a new one.",
    ]);
  });
});

describe("opting out and deleting", () => {
  beforeEach(() => signUp());

  it("treats a plain-words request as STOP", async () => {
    expect(await text(ME, "please stop texting me", at("2027-01-01", "12:00"))).toEqual([
      "You're unsubscribed from Consumption Diet and won't get more messages. Reply START to rejoin.",
    ]);
    expect(await tick(at("2027-01-02", "07:00"))).toEqual([]);
    expect(await text(ME, "hello?", at("2027-01-02", "08:00"))).toEqual([]);
  });

  it("stops everything on STOP and starts again on START", async () => {
    expect(await text(ME, "STOP", at("2027-01-01", "12:00"))).toEqual([]);
    expect(await tick(at("2027-01-02", "07:00"))).toEqual([]);
    await text(ME, "START", at("2027-01-02", "12:00"));
    expect(await tick(at("2027-01-03", "07:00"))).toHaveLength(1);
  });

  it("erases everything after DELETE is confirmed", async () => {
    await text(ME, "some private thing", at("2027-01-01", "12:00"));
    expect((await text(ME, "DELETE", at("2027-01-01", "12:01")))[0]).toContain("Reply DELETE again to confirm");
    expect((await text(ME, "delete", at("2027-01-01", "12:02")))[0]).toContain("Your data is erased");
    expect(state.db.tables.users).toHaveLength(0);
    expect(state.db.tables.enrollments).toHaveLength(0);
    expect(state.db.tables.messages).toHaveLength(0);
  });

  it("erases message text after 90 days", async () => {
    await text(ME, "something personal", at("2027-01-01", "12:00"));
    enrollment().status = "completed";
    await tick(at("2027-04-05", "12:00"));
    expect(state.db.tables.messages.every((m) => m.body === "")).toBe(true);
  });
});

describe("people we don't know", () => {
  it("explains itself once a day to a stranger", async () => {
    expect((await text(FRIEND, "who is this", at("2027-01-01", "12:00")))[0]).toContain("/start");
    expect(await text(FRIEND, "??", at("2027-01-01", "12:01"))).toEqual([]);
  });

  it("ignores numbers outside the US", async () => {
    expect(await text("+447700900123", "BEGIN", at("2027-01-01", "12:00"))).toEqual([]);
    expect(state.db.tables.users).toHaveLength(0);
  });

  it("handles a retried webhook once", async () => {
    state.db.now = at("2027-01-01", "12:00");
    await handleInbound(FRIEND, "BEGIN", "SM-same", state.db.now);
    await handleInbound(FRIEND, "BEGIN", "SM-same", state.db.now);
    expect(state.sent).toHaveLength(1);
  });
});

describe("nothing we send names a habit", () => {
  it("holds across a whole pilot signup and first week", async () => {
    await signUp();
    for (let day = 1; day <= 8; day += 1) {
      const date = `2027-01-0${day}`;
      await tick(at(date, "07:00"));
      await text(ME, "1", at(date, "07:05"));
      await tick(at(date, "20:00"));
      await text(ME, day % 2 ? "Y" : "N", at(date, "20:05"));
    }
    expect(state.sent.length).toBeGreaterThan(5);
    for (const message of state.sent) {
      expect(namesSensitiveHabit(message.body), message.body).toBe(false);
    }
  });
});

describe("signing up on the website", () => {
  const form = signupForm;

  it("saves the person and texts them once, then finishes by text", async () => {
    const t = at("2026-12-31", "14:15");
    state.db.now = t;
    expect(await webSignup(form, t)).toEqual({ status: "texted" });
    expect(state.sent.map((m) => m.to)).toEqual([ME]);
    expect(state.sent[0].body).toContain("Consumption Diet: Hi Sam, thanks for signing up.");
    expect(state.sent[0].body).toContain("STOP to cancel");
    expect(state.sent[0].body).toContain("Reply YES");

    await text(ME, "YES", t);
    await text(ME, "2:15pm", t);
    await text(ME, "7am", t);
    await text(ME, "YES", t);
    expect(enrollment()).toMatchObject({ habit_slug: "social-media", status: "scheduled", start_date: "2027-01-01" });
    expect(state.db.tables.users[0]).toMatchObject({ first_name: "Sam", convo_state: null });
  });

  it("sends nothing more if the number never replies", async () => {
    const t = at("2026-12-31", "14:15");
    state.db.now = t;
    await webSignup(form, t);
    expect(await webSignup(form, at("2026-12-31", "14:20"))).toEqual({ status: "already_texted" });
    await tick(at("2027-01-01", "12:00"));
    await tick(at("2027-01-02", "12:00"));
    expect(state.sent).toHaveLength(1);
    expect(state.db.tables.enrollments).toHaveLength(0);
  });

  it("rejects every deferred category without storing or texting", async () => {
    const t = at("2026-12-31", "14:15");
    for (const habit of ["alcohol", "nicotine", "weed", "porn", "gambling", "other", "sugar", "junk-food", "unknown"]) {
      expect(await webSignup({ ...form, habit }, t)).toMatchObject({ status: "invalid" });
    }
    expect(state.db.tables.users).toHaveLength(0);
    expect(state.sent).toHaveLength(0);
  });

  it("keeps people on a list until texting is switched on, then texts them during the day", async () => {
    process.env.SMS_PROGRAM_ENABLED = "false";
    const t = at("2026-12-01", "22:00");
    state.db.now = t;
    expect(await webSignup(form, t)).toEqual({ status: "waitlist" });
    expect(state.sent).toHaveLength(0);
    expect(state.db.tables.users[0]).toMatchObject({ first_name: "Sam", convo_state: "web_pending", convo_data: { habit: "social-media", custom: null } });

    process.env.SMS_PROGRAM_ENABLED = "true";
    expect(await tick(at("2026-12-20", "07:00"))).toEqual([]); // too early in the day
    const sent = await tick(at("2026-12-20", "10:00"));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("Hi Sam, thanks for signing up.");
    expect(await tick(at("2026-12-20", "10:15"))).toEqual([]);
  });

  it("checks the form before saving anything", async () => {
    const t = at("2026-12-31", "14:15");
    state.db.now = t;
    expect(await webSignup({ ...form, firstName: " " }, t)).toMatchObject({ status: "invalid" });
    expect(await webSignup({ ...form, phone: "555-0101" }, t)).toMatchObject({ status: "invalid" });
    expect(await webSignup({ ...form, consent: false }, t)).toMatchObject({ status: "invalid" });
    expect(await webSignup({ ...form, habit: "weed" }, t)).toMatchObject({ status: "invalid" });
    for (const birthDate of ["", "2012-01-01", "2028-01-01", "1988-02-30", "1900-01-01", undefined]) {
      expect(await webSignup({ ...form, birthDate }, t)).toMatchObject({ status: "invalid" });
    }
    expect(await webSignup({ ...form, website: "http://spam.example" }, t)).toEqual({ status: "waitlist" });
    expect(state.db.tables.users).toHaveLength(0);
    expect(state.sent).toHaveLength(0);
  });

  it("retains the opt-in evidence without ever persisting the date of birth", async () => {
    const t = at("2026-12-31", "14:15");
    await signUp();
    const user = state.db.tables.users[0];
    expect(user.sms_web_opt_in_at).toBe(t.toISOString());
    expect(user.sms_web_opt_in_version).toBe("2026-12-29-annual-v1");
    expect(user.sms_consent_at).toBeTruthy();
    expect(JSON.stringify(state.db.tables)).not.toContain("1988-04-12");
  });

  it("does not text old waitlist entries without current consent", async () => {
    state.db.tables.users.push(state.db.newRow("users", { phone: ME, convo_state: "web_pending", convo_data: { habit: "social-media" } }));
    expect(await tick(at("2027-01-01", "10:00"))).toEqual([]);
    expect(state.sent).toHaveLength(0);
  });

  it("won't text a number that opted out or already has a challenge", async () => {
    await signUp();
    const before = state.sent.length;
    expect(await webSignup(form, at("2027-01-01", "12:00"))).toEqual({ status: "already_enrolled" });
    await text(ME, "STOP", at("2027-01-01", "12:01"));
    enrollment().status = "canceled";
    expect(await webSignup(form, at("2027-01-01", "12:02"))).toMatchObject({ status: "invalid" });
    expect(state.sent).toHaveLength(before);
  });

  it("stops texting from the form once the hourly limit is reached", async () => {
    const t = at("2026-12-31", "14:15");
    state.db.now = t;
    for (let i = 0; i < WEB_TEXTS_PER_HOUR; i += 1) {
      state.db.tables.messages.push(state.db.newRow("messages", { direction: "out", kind: "onboarding", body: "x" }));
    }
    expect(await webSignup(form, t)).toEqual({ status: "waitlist" });
    expect(state.sent).toHaveLength(0);
  });

  it("uses the website answers if they text BEGIN before we text them", async () => {
    delete process.env.TWILIO_ACCOUNT_SID;
    const t = at("2026-12-31", "14:15");
    state.db.now = t;
    await webSignup(form, t);
    process.env.TWILIO_ACCOUNT_SID = "AC-test";
    const replies = await text(ME, "BEGIN", t);
    expect(replies[0]).toContain("Hi Sam");
    expect(replies).toHaveLength(1);
    expect(replies[0]).toContain("Reply YES");
  });
});

describe("founder outreach",()=>{
  it("disables extra founder sends even with prior consent", async () => {
    await signUp("social-media");
    process.env.FOUNDER_OUTREACH_ENABLED = "true";
    await tick(at("2027-01-01","07:00"));
    const t = at("2027-01-01","10:00");
    const userId = String(state.db.tables.users[0].id);
    const current = async () => (await liveEnrollment(userId))!;
    expect((await text(ME,"FOUNDER",t))[0]).toContain("no longer send separate");
    expect(await sendFounderExtra(await current(),"Keep going.","",t)).toBe("ineligible");
    expect(await sendFounderExtra(await current(),"Another note.","",t)).toBe("ineligible");
  });
  it("includes the founder note in the existing morning text",async()=>{
    await signUp("social-media");
    process.env.FOUNDER_OUTREACH_ENABLED="true";
    state.db.tables.founder_messages.push({send_date:"2027-01-01",scope_key:"all",enrollment_id:null,note:"I'm rooting for you.",youtube_id:null,video_path:null});
    const morning=await tick(at("2027-01-01","07:00"));
    expect(morning).toHaveLength(1);expect(morning[0]).toContain("From Brian: I'm rooting for you.");
    expect(morning[0]).toContain("Reply Y/N");
  });
  it("approves a video challenge only from the enrolled phone and hides the verification code in logs",async()=>{
    await signUp("social-media");
    process.env.FOUNDER_OUTREACH_ENABLED="true";
    state.db.tables.founder_video_verifications.push({enrollment_id:enrollment().id,code:"ABCDEF012345",expires_at:"2027-01-01T18:00:00Z",approved_at:null});
    const t=at("2027-01-01","10:00");
    await text(FRIEND,"VIDEO ABCDEF012345",t);
    expect(state.db.tables.founder_video_verifications[0].approved_at).toBeNull();
    await text(ME,"VIDEO ABCDEF012345",t);
    expect(state.db.tables.founder_video_verifications[0].approved_at).toBe(t.toISOString());
    expect(state.db.tables.messages.some(m=>m.body==="VIDEO ABCDEF012345")).toBe(false);
  });
});
