# Toll-free verification — Consumption Diet

**Status:** draft application information, not a claim of carrier approval. Obtain a dedicated sender; confirm the legal business details and monitored support inbox with Brian. Do not enable live SMS or send campaigns until approval.

## Actual launch scope

A voluntary adult (18+) US 30-day habit-accountability SMS program. Initial available habits: social media, impulse shopping, and binge streaming. No substance, gambling, adult-content, food-restriction, or custom challenges in this SMS launch. No medical treatment, promotional messages, purchased lists, weight-based incentives, or third-party marketing. Withings is separately optional and private, not part of SMS verification.

Recurring service-related messages: morning prompt, evening check-in, occasional challenge/weekly/payment updates, and replies requested by the subscriber. An AI coach replies to inbound texts. A participant may separately opt in to up to one extra founder-written message or video link per day. Optional accountability partner invitations are forwarded by the participant; the partner texts a code themselves after seeing disclosures and can opt out at any time. Partner frequency varies, up to one update per day plus a weekly summary.

## Public signup and policies

- Opt-in URL: https://www.consumptiondiet.com/start
- Terms: https://www.consumptiondiet.com/terms
- Privacy: https://www.consumptiondiet.com/privacy
- Support: hello@consumptiondiet.com (confirm this inbox is monitored before submission)
- Business legal name, address, EIN/registration details, authorized representative: confirm against the actual business records, not the app name.

The public enrollment form requests first name, US mobile number, one available habit, self-reported date of birth, and an unchecked mandatory consent box for the voluntary SMS-only service. The server checks age (18+) before saving the signup or initiating SMS. No birth date is saved. The site discloses automated recurring SMS, frequency, rates, STOP, HELP, terms, privacy, and that consent is not a condition of purchase. The form stores opt-in timestamp and disclosure version. The first text is a single confirmation; after YES the user selects their schedule and replies YES again before recurring texts start. Texting BEGIN only returns the website signup link unless the user already opted in there or has a live challenge. No old waitlist entries receive messages without the current consent.

## Sample messages

Use messages from `src/lib/texts.ts` rather than invented copy, with sample values substituted:

- Initial confirmation: Consumption Diet: Hi Sam, thanks for signing up. About 2 msgs/day plus replies. Msg & data rates may apply. Reply YES to continue, STOP to cancel, HELP for help. consumptiondiet.com/terms consumptiondiet.com/privacy
- Morning: Day 1/30: Pick one reason you want your attention back. Write it down where you'll see it tomorrow. Reply 1 if you're in.
- Evening: Day 1: Did you win today? Reply Y or N. Rough moment? Tell me what's going on.
- HELP: Consumption Diet help: hello@consumptiondiet.com. About 2 msgs/day plus replies; frequency varies. Msg & data rates may apply. Reply STOP to cancel.
- Optional personal founder encouragement: From Brian: Keep going. Video: [private consumptiondiet.com video link]

## Provider configuration and go-live checklist

1. Verify the actual legal business, website, and support email. Use a dedicated toll-free sender (not a number linked to another app). Prefer a dedicated Twilio subaccount or messaging service.
2. Submit a truthful description of all offered message types, the public opt-in URL, sample messages and terms/privacy. Keep screenshots of the live opt-in experience. Do not submit until site changes are deployed.
3. Await approval. Configure incoming SMS webhook POST to https://www.consumptiondiet.com/api/twilio/inbound. Set branded HELP/STOP/START handling in the messaging service (match actual Twilio capability for toll-free). The application records opt-outs; when Twilio sends OptOutType=HELP, it suppresses duplicate HELP replies.
4. Set server-only Twilio environment variables. Leave SMS_PROGRAM_ENABLED unset or false until the sender is approved. Enable it only for a controlled consenting-adult handset test, then verify initial confirmation, scheduled messages, AI replies, HELP, STOP, START, and optional founder consent.
5. Configure and verify authenticated recurring scheduler calls to /api/cron/tick before public launch. No real delivery has been tested without approved Twilio credentials.
6. Verify payments and optional connected scales separately. Do not add deferred habit categories without prior policy, safety and provider review.
