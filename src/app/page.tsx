import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  FileSearch,
  Lock,
  ScanLine,
  Shield,
  ShoppingBag,
  Stethoscope,
  Activity,
} from "lucide-react";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { repos } from "@/server/repositories";
import { formatINR } from "@/lib/utils";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { MedicineIntelligenceBar } from "@/components/intelligence/MedicineIntelligenceBar";
import { Badge, Button, PrescriptionBadge } from "@/components/primitives/ui";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureBootstrapped();
  const [featuredProducts, categories, doctors] = await Promise.all([
    repos.medicineProducts.findAll({
      filter: (p) => p.publicationStatus === "published" && p.featured,
      sortBy: "displayName",
      sortOrder: "asc",
    }),
    repos.categories.findAll({ sortBy: "displayOrder", sortOrder: "asc" }),
    repos.doctors.findAll({
      filter: (d) => d.verificationStatus === "approved",
      sortBy: "experienceYears",
      sortOrder: "desc",
    }),
  ]);

  const experiences = [
    {
      name: "MEDICART STORE",
      role: "Customer",
      href: "/customer",
      layout: "Editorial horizontal storefront",
      desc: "Instant medicine discovery, cart drawer, saved addresses, and simulated INR checkout.",
      icon: ShoppingBag,
    },
    {
      name: "MEDICART CARE",
      role: "Patient",
      href: "/patient",
      layout: "Timeline-first care companion",
      desc: "Appointments, digital prescription wallet, personal medicine cabinet, allergies, and consent.",
      icon: Activity,
    },
    {
      name: "MEDICART CLINICAL",
      role: "Doctor",
      href: "/doctor",
      layout: "Multi-panel consultation studio",
      desc: "Daily queue, consultation editor, live auto-detecting Rx composer, and PDF issuance.",
      icon: Stethoscope,
    },
    {
      name: "MEDICART PHARMACY",
      role: "Pharmacist",
      href: "/pharmacist",
      layout: "Split-view document studio",
      desc: "Prescription verification queue, zoom/rotate viewer, batch/expiry matching, and fulfilment.",
      icon: ClipboardCheck,
    },
    {
      name: "MEDICART OPERATIONS",
      role: "Administrator",
      href: "/admin",
      layout: "Enterprise table workspace",
      desc: "Automated medicine importer, inventory batches, order tracking, and staff approvals.",
      icon: Building2,
    },
    {
      name: "MEDICART CONTROL",
      role: "Super Admin",
      href: "/super-admin",
      layout: "Technical control plane",
      desc: "IAM, audit stream, provider health, encrypted integration keys, storage, and backups.",
      icon: Shield,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />

      <main className="flex-1">
        {/* Editorial Hero Band */}
        <section className="border-b border-border bg-surface">
          <div className="mx-auto max-w-7xl px-4 pb-16 pt-14 sm:px-6 lg:px-8 lg:pb-20 lg:pt-20">
            <div className="grid items-start gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-pine-border bg-pine-soft px-3 py-1 font-mono text-[10.5px] font-medium uppercase tracking-wider text-pine">
                  <Lock className="h-3 w-3" />
                  Local JSON Persistence · Zero SQL Required
                </div>
                <h1 className="mt-6 font-serif text-4xl font-normal leading-[1.08] tracking-[-0.02em] text-ink sm:text-5xl lg:text-[58px]">
                  Precision healthcare commerce, united with clinical care.
                </h1>
                <p className="mt-5 max-w-xl text-[15.5px] leading-relaxed text-ink-muted">
                  One integrated platform serving customers, patients, doctors, pharmacists, administrators, and system engineers — anchored by automatic medicine detection and source-attributed reference data.
                </p>

                {/* Live Medicine Intelligence Entry Point */}
                <div className="mt-8 max-w-2xl">
                  <MedicineIntelligenceBar />
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-subtle">
                    <span>Try detecting:</span>
                    {["Dolo 650", "Augmentin 625", "Pan-D", "Allegra 120", "Electral"].map((term) => (
                      <Link
                        key={term}
                        href={`/intelligence?q=${encodeURIComponent(term)}`}
                        className="underline decoration-border-strong underline-offset-4 transition-colors hover:text-pine hover:decoration-pine"
                      >
                        {term}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: Disciplined Editorial Feature Index */}
              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-xl border border-border bg-canvas">
                  <div className="flex items-center justify-between border-b border-border px-5 py-3">
                    <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                      Core Platform Services
                    </span>
                    <Badge tone="pine">Live Locally</Badge>
                  </div>
                  <div className="divide-y divide-border">
                    <Link
                      href="/intelligence"
                      className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-surface"
                    >
                      <FileSearch className="mt-0.5 h-5 w-5 shrink-0 text-pine" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-ink">MEDICART Intelligence</span>
                          <ArrowRight className="h-4 w-4 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-pine" />
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Automatic name, salt, strength, and provenance retrieval across local Indian references and RxNorm/openFDA.
                        </p>
                      </div>
                    </Link>
                    <Link
                      href="/mediscan"
                      className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-surface"
                    >
                      <ScanLine className="mt-0.5 h-5 w-5 shrink-0 text-pine" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-ink">MediScan Packaging & Barcode</span>
                          <ArrowRight className="h-4 w-4 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-pine" />
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Scan EAN barcodes, camera frames, or blister strip text with batch/expiry parsing and loose-pill safety guard.
                        </p>
                      </div>
                    </Link>
                    <Link
                      href="/prescriptions/upload"
                      className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-surface"
                    >
                      <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-pine" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-ink">Prescription Verification</span>
                          <ArrowRight className="h-4 w-4 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-pine" />
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Upload PDF/image prescriptions into private storage outside public directories for pharmacist review.
                        </p>
                      </div>
                    </Link>
                    <Link
                      href="/doctors"
                      className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-surface"
                    >
                      <Stethoscope className="mt-0.5 h-5 w-5 shrink-0 text-pine" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-ink">Book Clinical Consultation</span>
                          <ArrowRight className="h-4 w-4 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-pine" />
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Browse approved clinicians and reserve overlap-protected Asia/Kolkata appointment slots.
                        </p>
                      </div>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Category Ribbon */}
        <section className="border-b border-border bg-canvas">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-subtle">
                Categories
              </span>
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/medicines?category=${cat.slug}`}
                  className="rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-pine hover:text-pine"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Featured Editorial Product Grid */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-pine">
                Published Catalogue
              </p>
              <h2 className="mt-1 font-serif text-3xl text-ink">
                Essential reference formulations
              </h2>
            </div>
            <Link href="/medicines">
              <Button variant="outline" size="sm">
                Browse all medicines <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featuredProducts.slice(0, 6).map((product) => (
              <Link
                key={product.id}
                href={`/medicines/${product.id}`}
                className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-all hover:border-border-strong hover:shadow-sm"
              >
                <div className="aspect-[4/3] overflow-hidden border-b border-border bg-stone">
                  {product.imageUrl && (
                    <img
                      src={product.imageUrl}
                      alt={product.displayName}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[15px] font-semibold text-ink group-hover:text-pine">
                      {product.displayName}
                    </h3>
                    <PrescriptionBadge cls={product.prescriptionClass} />
                  </div>
                  <p className="mt-1 text-xs text-ink-muted line-clamp-1">
                    {product.saltComposition}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-subtle">
                    {product.manufacturerName} · {product.packageSize}
                  </p>
                  <div className="mt-auto flex items-baseline justify-between border-t border-border pt-3 mt-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-base font-semibold text-ink tabular-nums">
                        {formatINR(product.sellingPricePaise)}
                      </span>
                      {product.mrpPaise > product.sellingPricePaise && (
                        <span className="font-mono text-xs text-ink-subtle line-through tabular-nums">
                          {formatINR(product.mrpPaise)}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-medium text-pine">
                      {product.stockQuantity - product.reservedQuantity > 0 ? "In stock" : "Out of stock"}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Six Distinct Experiences Matrix */}
        <section className="border-y border-border bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="mb-8 max-w-2xl">
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-pine">
                Multi-Role Architecture
              </p>
              <h2 className="mt-1 font-serif text-3xl text-ink">
                Six dedicated product shells, one shared engine.
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                Every role operates inside its own layout architecture tailored to its real workflow — never a recycled dashboard template.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {experiences.map((exp) => {
                const Icon = exp.icon;
                return (
                  <Link
                    key={exp.name}
                    href={exp.href}
                    className="group flex flex-col rounded-xl border border-border bg-canvas p-5 transition-colors hover:border-pine hover:bg-surface"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-pine">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                        {exp.role}
                      </span>
                    </div>
                    <h3 className="mt-4 text-sm font-semibold tracking-[0.04em] text-ink">
                      {exp.name}
                    </h3>
                    <p className="mt-0.5 font-mono text-[10.5px] text-pine">{exp.layout}</p>
                    <p className="mt-2 text-xs leading-relaxed text-ink-muted">{exp.desc}</p>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Doctor Discovery Preview */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-pine">
                Approved Clinicians (Synthetic Demo)
              </p>
              <h2 className="mt-1 font-serif text-3xl text-ink">
                Consult with verified specialists
              </h2>
            </div>
            <Link href="/doctors">
              <Button variant="outline" size="sm">
                View directory <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {doctors.slice(0, 3).map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col rounded-xl border border-border bg-surface p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-ink">{doc.fullName}</h3>
                    <p className="text-xs font-medium text-pine">{doc.specialization}</p>
                  </div>
                  <Badge tone="pine">{doc.experienceYears}y exp</Badge>
                </div>
                <p className="mt-2 text-xs text-ink-muted">{doc.qualification}</p>
                <p className="mt-0.5 text-[11px] text-ink-subtle">{doc.hospitalOrClinic} · {doc.city}</p>
                <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                  <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                    {formatINR(doc.consultationFeePaise, false)}
                  </span>
                  <Link href={`/doctors/${doc.id}`}>
                    <Button size="sm" variant="secondary">Book slot</Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
