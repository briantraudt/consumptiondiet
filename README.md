# Consumption Diet

A year-long intentional-living program with one scheduled daily SMS and check-in. First 7 days free, then $12 once for all 365 days; no auto-renewal. No app or card required to start.

## How it works
1. Join at /start, consent and verify adult status; the first SMS asks for YES. Choose local time and date and confirm again.
2. Receive one scheduled text at the selected time each day, combining a prompt with a Y/N check-in. Replies record progress without a separate acknowledgment. STATS shows progress on request.
3. The day-seven text contains the $12 checkout link. If unpaid, pause on day 8. Payment resumes the saved day; pause time does not use up free days.
4. Use URGE, STATS, PAUSE, RESUME, TIME, STOP, HELP and DELETE by text. AI coaching is optional on request. A consenting partner may get a weekly summary.
5. On day 365, receive a link to the shareable results page, with no extra day-366 SMS.

Launch scope: adults in the US, social media, impulse shopping and streaming. Other tracks and Withings remain off pending provider/safety review.

## The pieces

| Piece | Where |
|---|---|
| Incoming texts: signup, commands, check-ins, partner codes, coach | `src/lib/conversation.ts` (via `src/app/api/twilio/inbound`) |
| Scheduler, called every 15 minutes | `src/lib/engine.ts` (via `src/app/api/cron/tick`) |
| Payment link and confirmation | `src/app/pay/[token]`, `src/app/api/stripe/webhook` |
| Reading what people type (commands, times, dates, opt-outs) | `src/lib/parse.ts` |
| When each text is due (pure logic) | `src/lib/schedule.ts` |
| Habits, screening questions, typed-habit rules | `src/lib/habits.ts`, `src/lib/custom-habit.ts` |
| Coach prompt and limits | `src/lib/coach.ts` |
| Every fixed text we send | `src/lib/texts.ts` |
| Sending, logging, pause and resume | `src/lib/core.ts` |
| Daily video and numbers | `/admin` |
| Database schema | `supabase/migrations` |

Daily prompts use the 365-day curriculum in `src/lib/daily-prompts.ts`: three launch tracks with first-month tailored milestones, eleven subsequent themes and five closing days. Safe habit-specific rows in the `prompts` table (`habit_slug`, `day_number`, `body`) override the curated copy without a deploy. Rows under `other` override the custom-habit track. See [January launch checklist](./docs/2027-launch.md).

## Rules built in

- **No routine text names a habit.** Carriers filter on those words and texts show on lock screens. `tests/texts.test.ts` checks every fixed text, and a coach reply that names a habit is replaced with a fixed one.
- **Consent is confirmed from the person's own phone.** Whether they used the form or texted BEGIN, they see the disclosures and reply YES by text. Nothing recurring is sent before that. Form-triggered first texts are capped per hour.
- **Partners opt in themselves.** The user forwards an invite; the partner texts `PARTNER <code>` from their own phone. We never text a number someone else supplied.
- **Age gate.** Date of birth is asked once; under 18 is declined, and the alcohol challenge needs 21. Only the result is stored.
- **Safety.** Alcohol and gambling ask screening questions by text; answers that suggest dependence or crisis get a helpline and signup stops. Crisis and medical wording in any text gets a fixed 988 / 911 reply and never reaches the model.
- **Opt-out in any words.** "Please stop texting me" is treated like STOP.
- **Held habits.** `HELD_HABITS` in `src/lib/habits.ts` lists habits not offered yet (currently weed).
- **Retention.** Message text is erased 90 days after it was sent. DELETE erases everything.
- **One scheduled message per day.** Every send is claimed in `scheduled_sends` first. A text more than 2 hours late is skipped.

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run dev
```

## Checks

```bash
npm test        # unit tests (schedule, parsing, wording rules, screening, signatures)
npm run lint
npm run build
```

## Environment variables

See `.env.example`. All secrets are server-only.

## Webhooks to register

- **Stripe**: `POST https://www.consumptiondiet.com/api/stripe/webhook`, events `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
- **Twilio**: on the messaging service or number, incoming messages `POST https://www.consumptiondiet.com/api/twilio/inbound`. `APP_URL` must match the URL Twilio calls exactly, or signature checks fail.

## Scheduler

`GET /api/cron/tick` with `Authorization: Bearer $CRON_SECRET`, every 15 minutes. Configured in vercel.json on the existing Pro team. CRON_SECRET must be set in production; verify runtime execution before enabling SMS.

## Not built yet

- "Cut down" goals with a personal limit, for habits like sugar or social media.
- Storing the person's own reason and slip plan and sending them back later.
- RESTART (back to day 1) and continuing after day 30.
- A QR code on `/start` for desktop visitors.
- Admin view of conversations.
