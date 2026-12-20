import React from "react";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { MediScanStudio } from "@/components/intelligence/MediScanStudio";
import { Badge } from "@/components/primitives/ui";

export default function MediScanPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <Badge tone="pine">Camera · Upload · Barcode · Packaging Text</Badge>
          <h1 className="mt-3 font-serif text-4xl text-ink">MediScan</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Identify medicine strips, boxes, and bottle labels with automatic barcode and packaging text extraction. Unmarked loose pills are intentionally blocked for patient safety.
          </p>
        </div>
        <MediScanStudio />
      </main>
      <PublicFooter />
    </div>
  );
}
