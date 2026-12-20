import React from "react";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { Panel } from "@/components/primitives/ui";

export default function HelpPage() {
  const faqs = [
    {
      q: "Does MEDICART require MySQL, PostgreSQL, or MongoDB?",
      a: "No. All records persist locally in structured JSON files under data/ with atomic replacement, serialized write queues, and SHA-256 verified backups.",
    },
    {
      q: "Can I use automatic medicine detection offline?",
      a: "Yes. The shared Local Indian Reference Library works fully offline. External providers (RxNorm, openFDA, DailyMed) activate automatically when internet connectivity is available.",
    },
    {
      q: "Why are real payments not processed?",
      a: "This is an academic demonstration platform. Checkout clearly simulates INR payments and never collects real card numbers, CVVs, or UPI PINs.",
    },
  ];
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="font-serif text-4xl text-ink">Help Centre</h1>
        <div className="mt-6 space-y-3">
          {faqs.map((f) => (
            <Panel key={f.q} className="p-5">
              <h2 className="text-sm font-semibold text-ink">{f.q}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{f.a}</p>
            </Panel>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
