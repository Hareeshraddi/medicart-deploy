import React from "react";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { MedicineIntelligenceBar } from "@/components/intelligence/MedicineIntelligenceBar";
import { Badge, Panel } from "@/components/primitives/ui";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function IntelligencePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await ensureBootstrapped();
  const params = await searchParams;
  const refs = await repos.medicineReferences.findAll({ sortBy: "brandName", sortOrder: "asc" });

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <Badge tone="pine">Shared Across All 6 Roles</Badge>
          <h1 className="mt-3 font-serif text-4xl text-ink">MEDICART Intelligence</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Type any brand name, generic salt, manufacturer, or EAN barcode to automatically detect medicines, inspect field-level provenance, and compare verified Indian reference records.
          </p>
        </div>

        <MedicineIntelligenceBar initialQuery={params.q ?? ""} autoFocus />

        <div className="mt-12">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Shared Local Reference Library ({refs.length} entries)
            </h2>
            <span className="text-xs text-ink-subtle">Offline-ready</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {refs.map((ref) => (
              <Link key={ref.id} href={`/medicines/${ref.id}`}>
                <Panel className="h-full p-4 transition-colors hover:border-pine">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{ref.brandName}</span>
                    <span className="font-mono text-[10px] text-ink-subtle">{ref.strength}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted line-clamp-1">{ref.saltComposition}</p>
                  <p className="mt-1 text-[11px] text-ink-subtle">{ref.manufacturer}</p>
                  <div className="mt-3 flex items-center justify-between text-[10px] font-mono">
                    <span className="text-pine">{ref.prescriptionClass}</span>
                    <span className="text-ink-subtle">{ref.barcode || "No barcode"}</span>
                  </div>
                </Panel>
              </Link>
            ))}
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
