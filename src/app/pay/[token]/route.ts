import { NextResponse } from "next/server";
import Stripe from "stripe";
import { appUrl, challengePriceCents } from "@/lib/config";
import { db } from "@/lib/db";

export const maxDuration = 30;

/** The link sent by text. Opens Stripe's hosted checkout for this person's challenge. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{24}$/.test(token)) {
    return new NextResponse("This payment link isn't valid.", { status: 404 });
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    return new NextResponse("Payments aren't open yet. Please try again soon.", { status: 503 });
  }

  const { data } = await db()
    .from("enrollments")
    .select("id, status, paid_at, stripe_checkout_session_id")
    .eq("result_token", token)
    .in("status", ["pending_payment", "scheduled", "active", "paused"])
    .limit(1);
  const enrollment = data?.[0];
  if (!enrollment) {
    return new NextResponse("This payment link has expired. Text BEGIN to start again.", { status: 404 });
  }
  if (enrollment.paid_at) {
    return NextResponse.redirect(`${appUrl()}/start/success`, 303);
  }

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    // Reuse the single open session even across browsers, devices and retries.
    // A completed session is never replaced while its webhook is being processed.
    const previousId = enrollment.stripe_checkout_session_id as string | null;
    if (previousId) {
      const previous = await stripe.checkout.sessions.retrieve(previousId);
      if (previous.status === "complete") return NextResponse.redirect(`${appUrl()}/start/success`, 303);
      if (previous.status === "open" && previous.url) return NextResponse.redirect(previous.url, 303);
      if (previous.status !== "expired") throw new Error("Existing checkout is not replaceable.");
    }
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: enrollment.id,
      metadata: { enrollment_id: enrollment.id, program: "consumption-diet-annual-v1" },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: challengePriceCents(),
            // The habit is never sent to Stripe.
            product_data: { name: "Consumption Diet: 365-Day Program" },
          },
        },
      ],
      success_url: `${appUrl()}/start/success`,
      cancel_url: `${appUrl()}/start`,
    }, { idempotencyKey: `annual-${enrollment.id}-${previousId ?? "initial"}` });
    if (!session.url) throw new Error("Stripe returned no checkout URL.");
    const update = db().from("enrollments").update({ stripe_checkout_session_id: session.id }).eq("id", enrollment.id).is("paid_at", null);
    const { error } = await (previousId ? update.eq("stripe_checkout_session_id", previousId) : update.is("stripe_checkout_session_id", null));
    if (error) throw new Error("Could not safely save checkout session.");
    return NextResponse.redirect(session.url, 303);
  } catch (err) {
    console.error("pay: stripe checkout failed", err instanceof Error ? err.message : err);
    return new NextResponse("We couldn't open checkout. Please try the link again.", { status: 502 });
  }
}
