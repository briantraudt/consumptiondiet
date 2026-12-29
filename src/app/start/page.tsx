import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { SignupForm } from "@/components/signup-form";

export const metadata: Metadata = {
  title: "Start your year | Consumption Diet",
  description: "Build a better habit over 365 days with one daily text and a coach by text.",
};
export const dynamic = "force-dynamic";

const steps = [
  { title: "Sign up, then reply to our text", body: "Confirm your age here, then reply YES to verify your number and set your start date and daily time. It takes about a minute." },
  { title: "Get one text each day", body: "One clear thing to do that day. Pick the time that works for you." },
  { title: "Check in when you are ready", body: "Reply Y or N. A slip doesn't reset anything. Hard moment? Text back and your AI coach answers." },
];

export default function StartPage() {
  return (
    <PageShell>
      <h1 className="text-balance text-4xl font-semibold leading-tight sm:text-5xl">One habit. One year.</h1>
      <p className="mt-5 text-lg leading-7 text-white/85">
        Sign up for the SMS challenge here, then continue by text. No app, no account, no card to start.
      </p>

      <p className="mt-3 text-base text-white/80">First 7 days free. Then $12 for all 365 days. No automatic renewal.</p>

      <div className="mt-8">
        <SignupForm />
      </div>

      <ol className="mt-12 grid gap-6">
        {steps.map((step, i) => (
          <li className="flex gap-4" key={step.title}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#4aa23a] text-base font-semibold text-[#4aa23a]">
              {i + 1}
            </span>
            <div>
              <h2 className="text-lg font-semibold">{step.title}</h2>
              <p className="mt-1 leading-7 text-white/80">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <p className="mt-12 text-sm leading-6 text-white/65">
        For adults 18 and over in the US. The coach is an AI, not a person, and this is not medical care.
      </p>
    </PageShell>
  );
}
