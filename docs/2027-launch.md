# January 2027 launch checklist

## Product direction
A founder-led, SMS-first 30-day reset. Consume less. Live more. No engagement-maximizing app. One habit at a time. Seven free days, then the existing $31 one-time charge. AI is disclosed; founder notes are explicitly attributed only when actually written by the founder.

## Implemented in this branch
- Nine enabled habit tracks, ten tailored days each, plus a shared 30-day curriculum for other days and custom habits.
- Existing habit-specific database prompts retain editorial priority. Invalid, overly long, or explicitly sensitive overrides fall back to curated copy.
- No new personal data, schema, recurring subscription or new safety categories.

Current SMS launch scope supersedes the earlier broader tracks above: social media, impulse shopping, and streaming only. See [Twilio readiness](twilio-toll-free-verification.md). Keep SMS_PROGRAM_ENABLED false pending verification.
## Required before inviting real participants
- Independent code review, npm ci, npm test, npm run lint, npm run build.
- Confirm Twilio sender approval/registration, inbound signatures, consent records, STOP/HELP, and actual handset delivery.
- Confirm the Supabase migrations are present, access controls and deletion work, and backup/retention practices match the privacy policy.
- Configure a secured 15-minute call to /api/cron/tick (the current vercel.json only schedules the founder project-plan email). Verify timezone, duplicate prevention, and failure alerts; do not send unsolicited messages.
- Confirm Stripe price, actual test-mode checkout, signed webhook, day-8 pause/resume, cancellation/refund policy, and separately verify production configuration.
- Confirm model configuration and safe fallback, medical/crisis referrals, rate limits, and data handling.
- Exercise the full web-to-SMS-to-payment journey with consenting adult testers; no medical outcome claims. Have safety copy and escalation reviewed by a qualified professional.

## Next product slices
1. Optional private WHY and replacement activity: explicit opt-in to storing personal context; never repeat sensitive details in outbound SMS or partner updates; support editing and deletion; no automatic extension of consent.
2. Reclaimed-life metrics: optional self-reported minutes and discretionary dollars actually avoided, clearly labeled estimates. Private by default; share totals only after permission.
3. Founder story and four weekly notes: founder supplies/approves actual words and whether personal details may be published. Keep a neutral notification linking to a public note.
4. January cohort: 10-20 consenting adults, measure enrollment confirmation, day-7 check-ins, payment conversion, completion, voluntary referrals, opt-outs and safety incidents. No automatic public rollout.
5. Individual landing pages; reduction goals only for suitable nonclinical habits; continuing plan only by explicit opt-in.

No production settings changed by this branch. Target launch is January 1, subject to the gates above.
