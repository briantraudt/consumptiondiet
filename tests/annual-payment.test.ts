import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";

const state = vi.hoisted(() => ({ recordPayment: vi.fn(async () => true) }));
vi.mock("@/lib/engine", () => ({ recordPayment: state.recordPayment }));
import { POST } from "@/app/api/stripe/webhook/route";

const secret = "whsec_test_annual";
const stripe = new Stripe("sk_test_annual");
function webhook(session: Record<string, unknown> = {}, validSignature = true) {
  const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: {
    client_reference_id: "test-enrollment", payment_status: "paid", mode: "payment",
    metadata: { program: "consumption-diet-annual-v1" }, amount_total: 1200,
    currency: "usd", customer: "cus_test", ...session,
  } } });
  const sig = stripe.webhooks.generateTestHeaderString({ payload, secret });
  return new Request("https://www.consumptiondiet.com/api/stripe/webhook", { method: "POST", body: payload, headers: { "stripe-signature": validSignature ? sig : "invalid" } });
}
beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_annual");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
  state.recordPayment.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("annual Stripe payment webhook", () => {
  it("accepts a signed paid $12 annual USD checkout", async () => {
    expect((await POST(webhook())).status).toBe(200);
    expect(state.recordPayment).toHaveBeenCalledWith("test-enrollment", "cus_test");
  });
  it("rejects forged signatures", async () => {
    expect((await POST(webhook({}, false))).status).toBe(400);
    expect(state.recordPayment).not.toHaveBeenCalled();
  });
  it.each([{ amount_total: 100 }, { currency: "eur" }, { payment_status: "unpaid" }, { mode: "subscription" }, { metadata: { program: "other" } }])("does not unlock enrollment for an incorrect payment (%j)", async (change) => {
    expect((await POST(webhook(change))).status).toBe(200);
    expect(state.recordPayment).not.toHaveBeenCalled();
  });
});
