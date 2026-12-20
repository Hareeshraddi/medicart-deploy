import React from "react";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto max-w-3xl flex-1 px-4 py-12 sm:px-6 space-y-4">
        <h1 className="font-serif text-4xl text-ink">Terms of Use</h1>
        <p className="text-xs leading-relaxed text-ink-muted">
          MEDICART is an academic demonstration platform. It does not hold clinical or pharmacy licensing, does not diagnose medical conditions, does not independently prescribe medication, and does not process real financial transactions.
        </p>
      </main>
      <PublicFooter />
    </div>
  );
}
