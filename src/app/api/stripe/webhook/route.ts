import { NextResponse } from "next/server";
import Stripe from "stripe";
import { challengePriceCents } from "@/lib/config";
import { recordPayment } from "@/lib/engine";

export const maxDuration = 30;

export async function POST(request: Request) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secretKey || !webhookSecret) {
    return NextResponse.json({ message: "Stripe is not configured." }, { status: 500 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ message: "Missing signature." }, { status: 400 });

  const stripe = new Stripe(secretKey);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, webhookSecret);
  } catch {
    return NextResponse.json({ message: "Invalid signature." }, { status: 400 });
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object;
    const enrollmentId = session.client_reference_id ?? session.metadata?.enrollment_id;
    if (enrollmentId && session.payment_status === "paid" && session.mode === "payment" &&
      session.metadata?.program === "consumption-diet-annual-v1" && session.amount_total === challengePriceCents() && session.currency === "usd") {
      const customerId = typeof session.customer === "string" ? session.customer : null;
      try {
        await recordPayment(enrollmentId, customerId);
      } catch (err) {
        console.error("stripe webhook: recording payment failed", err instanceof Error ? err.message : err);
        // A 500 makes Stripe retry, which is what we want.
        return NextResponse.json({ message: "Could not record payment." }, { status: 500 });
      }
    }
  }

  return NextResponse.json({ received: true });
}
