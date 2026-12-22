import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = { title: "Terms | Consumption Diet" };

const h2 = "mt-8 text-xl font-semibold";
const p = "mt-3 leading-7 text-white/85";

export default function TermsPage() {
  return (
    <PageShell>
      <h1 className="text-4xl font-semibold">Terms</h1>
      <p className={p}>Last updated December 22, 2026.</p>
      <p className={p}>Consumption Diet is a service operated by Good Business HQ LLC. Contact us at <a className="underline" href="mailto:hello@consumptiondiet.com">hello@consumptiondiet.com</a>.</p>

      <h2 className={h2}>What this is</h2>
      <p className={p}>
        Consumption Diet is a 30-day challenge delivered by text message. The initial SMS program offers challenges for social media, impulse shopping, and streaming. Other challenges are not currently offered by SMS. We send a daily prompt, an evening check-in, and replies from an AI coach when you text us. A scheduled morning text may include an optional founder-written note or video link. The founder is not a live support or medical service.
      </p>

      <h2 className={h2}>What this is not</h2>
      <p className={p}>
        This is not medical care or mental health care, and it does not diagnose or treat any condition. The coach is an AI, not a person, and it can be wrong. Do not rely on it for medical decisions. If your body may depend on a substance, talk to a doctor before you stop. In an emergency call 911. If you are thinking about harming yourself, call or text 988.
      </p>

      <h2 className={h2}>Text messages</h2>
      <p className={p}>
        You join voluntarily on our website after confirming you are at least 18 and checking the SMS opt-in box. Texting BEGIN only returns the signup link; it does not enroll you. Reply YES to the first message to verify your number, then select your schedule and reply YES to start recurring automated texts from Consumption Diet: about 2 a day for 30 days, plus replies and occasional challenge-related updates. Consent is not a condition of any purchase. Message frequency varies. You may separately opt in by texting FOUNDER ON to receive up to one additional personal message per day during your active challenge. FOUNDER OFF stops these additional messages; STOP stops all messages. Message and data rates may apply. Reply STOP at any time to cancel. Reply HELP for help, or email hello@consumptiondiet.com. Carriers are not liable for delayed or undelivered messages.
      </p>

      <h2 className={h2}>Accountability partners</h2>
      <p className={p}>
        If you want a partner, we give you an invitation to forward yourself. We never text someone because another person gave us their number. An adult partner voluntarily joins by texting the code from their own phone after reading the invitation, gets up to one text a day plus a Sunday summary, and can reply STOP at any time. Partners are never told which habit you chose.
      </p>

      <h2 className={h2}>Price and refunds</h2>
      <p className={p}>
        Your first 7 days are free, with no card needed. To continue, the full 30 days cost $31, paid once through a secure link we text you. It is not a subscription and does not renew. If you don&apos;t pay, your texts stop and nothing is charged. If you pay and it isn&apos;t for you, email us within 7 days of paying and we&apos;ll refund you.
      </p>

      <h2 className={h2}>Who can use it</h2>
      <p className={p}>
        You must be 18 or older and have a US mobile number. We ask for your date of birth to confirm your age. We keep only the result of the age check, not the date of birth.
      </p>

      <h2 className={h2}>Contact</h2>
      <p className={p}>hello@consumptiondiet.com</p>
    </PageShell>
  );
}
