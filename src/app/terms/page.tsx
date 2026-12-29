import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = { title: "Terms | Consumption Diet" };

const h2 = "mt-8 text-xl font-semibold";
const p = "mt-3 leading-7 text-white/85";

export default function TermsPage() {
  return (
    <PageShell>
      <h1 className="text-4xl font-semibold">Terms</h1>
      <p className={p}>Last updated December 29, 2026.</p>
      <p className={p}>Consumption Diet is a service operated by Good Business HQ LLC. Contact us at <a className="underline" href="mailto:hello@consumptiondiet.com">hello@consumptiondiet.com</a>.</p>

      <h2 className={h2}>What this is</h2>
      <p className={p}>
        Consumption Diet is a 365-day program delivered by text message. The initial SMS program offers challenges for social media, impulse shopping, and streaming. Other challenges are not currently offered by SMS. We send one scheduled message per day at your chosen time, combining a prompt and check-in. The message can include a founder-written note or video. Account, setup, payment and requested coaching replies are additional. The founder is not a live support or medical service.
      </p>

      <h2 className={h2}>What this is not</h2>
      <p className={p}>
        This is not medical care or mental health care, and it does not diagnose or treat any condition. The coach is an AI, not a person, and it can be wrong. Do not rely on it for medical decisions. If your body may depend on a substance, talk to a doctor before you stop. In an emergency call 911. If you are thinking about harming yourself, call or text 988.
      </p>

      <h2 className={h2}>Text messages</h2>
      <p className={p}>
        You join voluntarily on our website after confirming you are at least 18 and checking the SMS opt-in box. Texting BEGIN only returns the signup link; it does not enroll you. Reply YES to the first message to verify your number, then select your schedule and reply YES to start recurring automated texts from Consumption Diet: one scheduled text per day for 365 days, plus setup, payment, account and requested coaching replies. Consent is not a condition of any purchase. Message frequency varies. Founder encouragement is included in the daily text rather than sent separately. Routine Y/N check-ins are recorded without a separate reply. Message and data rates may apply. Reply STOP at any time to cancel. Reply HELP for help, or email hello@consumptiondiet.com. Carriers are not liable for delayed or undelivered messages.
      </p>

      <h2 className={h2}>Accountability partners</h2>
      <p className={p}>
        If you want a partner, we give you an invitation to forward yourself. We never text someone because another person gave us their number. An adult partner voluntarily joins by texting the code from their own phone after reading the invitation, gets up to one weekly summary, and can reply STOP at any time. Partners are never told which habit you chose.
      </p>

      <h2 className={h2}>Price and refunds</h2>
      <p className={p}>
        Your first 7 days are free, with no card needed. To continue, the full 365 days cost $12, paid once through a secure link we text you. It is a one-time charge and does not automatically renew. Paused days are saved; a new year requires a new opt-in and payment. If you don&apos;t pay, your texts stop and nothing is charged. If you pay and it isn&apos;t for you, email us within 7 days of paying and we&apos;ll refund you.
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
