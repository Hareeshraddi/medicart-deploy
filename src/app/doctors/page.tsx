import React from "react";
import Link from "next/link";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { repos } from "@/server/repositories";
import { formatINR } from "@/lib/utils";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { Badge, Button, Panel } from "@/components/primitives/ui";

export const dynamic = "force-dynamic";

export default async function DoctorsPage() {
  await ensureBootstrapped();
  const doctors = await repos.doctors.findAll({
    filter: (d) => d.verificationStatus === "approved",
    sortBy: "experienceYears",
    sortOrder: "desc",
  });

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <Badge tone="pine">Verified Synthetic Profiles</Badge>
          <h1 className="mt-3 font-serif text-4xl text-ink">Doctor Directory</h1>
          <p className="mt-2 text-sm text-ink-muted">
            All clinicians shown below have approved demonstration profiles and live overlap-protected appointment calendars (Asia/Kolkata).
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {doctors.map((doc) => (
            <Panel key={doc.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-ink">{doc.fullName}</h2>
                  <p className="text-xs font-medium text-pine">{doc.specialization}</p>
                </div>
                <Badge tone="pine">{doc.experienceYears} yrs</Badge>
              </div>
              <p className="mt-2 text-xs text-ink-muted">{doc.qualification}</p>
              <p className="mt-1 text-xs text-ink-subtle">{doc.hospitalOrClinic} · {doc.city}</p>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted line-clamp-3">{doc.biography}</p>
              <div className="mt-auto flex items-center justify-between border-t border-border pt-4 mt-4">
                <div>
                  <div className="font-mono text-sm font-semibold text-ink tabular-nums">
                    {formatINR(doc.consultationFeePaise, false)}
                  </div>
                  <div className="text-[10px] text-ink-subtle">Consultation fee (Demo)</div>
                </div>
                <Link href={`/doctors/${doc.id}`}>
                  <Button size="sm">View &amp; Book</Button>
                </Link>
              </div>
            </Panel>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
