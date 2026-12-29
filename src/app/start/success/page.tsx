import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = { title: "Payment confirmation | Consumption Diet", robots: { index: false } };

export default function SuccessPage() {
  return (
    <PageShell>
      <div className="border-l-2 border-[#4aa23a] pl-5">
        <h1 className="text-4xl font-semibold leading-tight sm:text-5xl">Thank you.</h1>
        <p className="mt-5 text-lg leading-7 text-white/90">
          We are confirming your payment. Your daily texts continue once your payment is verified.
        </p>
        <p className="mt-4 text-lg leading-7 text-white/90">You can close this page. Everything else happens by text.</p>
      </div>
    </PageShell>
  );
}
