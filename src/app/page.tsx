import {
  Crosshair,
  Dumbbell,
  UsersRound,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const heroCategories = [
  { label: "Purpose", icon: Crosshair },
  { label: "Health", icon: Dumbbell },
  {
    label: "Relationships",
    icon: UsersRound,
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[#061f34]">
      <section className="bg-[#061f34] text-[#061f34]">
        <div className="relative min-h-screen overflow-hidden">
          <Image
            alt="Black-and-white poolside view of palm trees beside the ocean"
            className="absolute inset-0 h-full w-full object-cover object-[center_45%]"
            fill
            priority
            sizes="100vw"
            src="/brand/hero-pool-palms.jpg"
          />
          <div className="absolute inset-0 bg-[#061f34]/12" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#061f34]/96 via-[#061f34]/64 to-[#061f34]/14" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#061f34]/70 to-transparent" />

          <div className="absolute left-0 right-0 top-12 z-20 flex justify-center px-6 sm:left-8 sm:right-auto sm:top-8 sm:block sm:px-0 lg:left-10">
            <a className="block" href="#" aria-label="Consumption Diet home">
              <Image
                alt="Consumption Diet"
                className="h-auto w-72 opacity-95 sm:w-72"
                height={167}
                priority
                src="/brand/consumption-diet-logo-hero-mobile.png"
                width={1809}
              />
            </a>
          </div>

          <div className="relative mx-auto flex min-h-screen max-w-6xl items-center px-6 pb-52 pt-28 sm:px-8 sm:pb-36 lg:px-10 lg:py-24">
            <div className="max-w-3xl border-l-2 border-[#4aa23a] pl-5 sm:pl-8">
              <h1 className="max-w-4xl text-balance text-[clamp(2.9rem,12vw,5rem)] font-semibold leading-[0.93] text-white drop-shadow-sm sm:text-7xl lg:text-8xl">
                <span className="whitespace-nowrap">Consume Less.</span>
                <br />
                Live More.
              </h1>
              <p className="mt-8 max-w-2xl text-pretty text-xl leading-8 text-white/90 sm:text-2xl sm:leading-9">
                Quit one habit in 30 days. A text each morning, a check-in
                each night, and a coach by text when it gets hard.
              </p>
              <div className="mt-10">
                <Link
                  className="inline-flex min-h-14 items-center justify-center rounded-sm bg-[#2f7d24] px-8 text-lg font-semibold text-white shadow-sm transition hover:bg-[#25651c] focus:outline-none focus:ring-2 focus:ring-[#4aa23a] focus:ring-offset-2 focus:ring-offset-[#061f34]"
                  href="/start"
                >
                  Start your 30 days
                </Link>
                <p className="mt-4 text-base font-medium text-white/85">
                  First 7 days free. No app. No card to start.
                </p>
              </div>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#061f34]/82 via-[#061f34]/42 to-transparent text-white sm:bg-[#061f34]/90 sm:backdrop-blur-md">
            <div className="mx-auto max-w-6xl px-3 pb-5 pt-12 sm:px-8 sm:py-0 lg:px-10">
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-5 sm:flex-nowrap sm:justify-between sm:gap-8">
                {heroCategories.map(({ icon: Icon, label }) => (
                  <div
                    className="flex shrink-0 basis-[28%] flex-col items-center justify-center gap-2 text-center text-[0.6rem] font-semibold uppercase tracking-[0.06em] sm:min-w-max sm:basis-auto sm:flex-1 sm:flex-row sm:gap-3 sm:py-5 sm:text-sm sm:tracking-[0.16em]"
                    key={label}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#4aa23a] text-[#4aa23a] sm:h-10 sm:w-10">
                      <Icon
                        aria-hidden="true"
                        className="h-5 w-5 sm:h-[22px] sm:w-[22px]"
                        strokeWidth={2.2}
                      />
                    </span>
                    <span className="max-w-full text-white/90">
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="about-consumption-diet" className="border-t border-white/10 bg-[#061f34] text-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 sm:px-8 lg:grid-cols-[2fr_1fr] lg:px-10">
          <div>
            <h2 className="text-2xl font-semibold" id="about-consumption-diet">About Consumption Diet</h2>
            <p className="mt-3 max-w-2xl leading-7 text-white/85">
              Consumption Diet is a service of Good Business HQ LLC. Our 30-day habit-accountability program combines morning prompts, evening check-ins and AI coaching by text for adults in the United States.
            </p>
            <p className="mt-3 max-w-2xl leading-7 text-white/75">
              Our initial SMS challenges focus on social media, impulse shopping and streaming. The first 7 days are free, with no card required. Continuing the full 30 days costs $31 as a one-time payment.
            </p>
            <Link className="mt-5 inline-block font-semibold text-[#8bce7c] underline underline-offset-4" href="/start">
              View the program and SMS signup
            </Link>
          </div>
          <div>
            <h3 className="text-lg font-semibold">Contact &amp; support</h3>
            <p className="mt-3 leading-7 text-white/85">Good Business HQ LLC</p>
            <a className="mt-1 inline-block break-all text-[#8bce7c] underline underline-offset-4" href="mailto:hello@consumptiondiet.com">hello@consumptiondiet.com</a>
            <p className="mt-3 text-sm leading-6 text-white/75">For SMS help, reply HELP. Reply STOP at any time to opt out. Message and data rates may apply.</p>
          </div>
        </div>
        <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/15 px-6 py-6 text-sm text-white/75 sm:px-8 lg:px-10">
          <span>Consumption Diet · Good Business HQ LLC</span>
          <Link className="underline-offset-4 hover:underline" href="/privacy">Privacy Policy</Link>
          <Link className="underline-offset-4 hover:underline" href="/terms">Terms of Service</Link>
        </footer>
      </section>
    </main>
  );
}
