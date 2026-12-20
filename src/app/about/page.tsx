import React from "react";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { Badge, Panel } from "@/components/primitives/ui";

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <Badge tone="pine">Academic Mini Project</Badge>
        <h1 className="mt-3 font-serif text-4xl text-ink">About MEDICART</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          MEDICART is an integrated healthcare commerce and clinical management platform engineered as a VTU BE CSE mini project. It demonstrates six genuinely distinct role-based application shells powered by one shared medicine intelligence engine, local atomic JSON persistence (zero SQL/external DB servers), transactional inventory safeguards, and server-side RBAC.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Panel className="p-5">
            <h2 className="text-sm font-semibold text-ink">Zero-SQL Local Storage</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Every collection is persisted under `data/*.json` using write-temp-fsync-rename atomic replacement, serialized async write queues, and a crash-recoverable transaction journal.
            </p>
          </Panel>
          <Panel className="p-5">
            <h2 className="text-sm font-semibold text-ink">Source-Attributed Intelligence</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Medicine detection prioritizes local Indian reference records first and optionally queries NIH RxNorm, openFDA, and NLM DailyMed with strict field provenance and market labeling.
            </p>
          </Panel>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
