"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Boxes,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Package,
  ScanLine,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import type {
  DoctorProfile,
  ImportJob,
  InventoryBatch,
  MedicineProduct,
  MedicineReference,
  Order,
  PharmacistProfile,
  Supplier,
} from "@/types/domain";
import { formatINR } from "@/lib/utils";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { Badge, Button, Input, Label, Panel, PrescriptionBadge, Textarea } from "@/components/primitives/ui";
import { MedicineIntelligenceBar } from "@/components/intelligence/MedicineIntelligenceBar";
import { NotificationsPopover } from "@/components/shared/NotificationsPopover";
import { useAuth } from "@/components/shared/AppProviders";

interface OverviewData {
  metrics: Record<string, number>;
  categoryRevenue: Array<{ category: string; rupees: number }>;
  lowStockProducts: MedicineProduct[];
  expiringBatches: InventoryBatch[];
  pendingDoctors: DoctorProfile[];
  pendingPharmacists: PharmacistProfile[];
  recentOrders: Order[];
  recentImports: ImportJob[];
  suppliers: Supplier[];
}

export function AdminExperience() {
  const { user, signOut, openAssistant } = useAuth();
  const [section, setSection] = useState<"overview" | "catalogue" | "import" | "inventory" | "approvals" | "orders">("overview");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [products, setProducts] = useState<MedicineProduct[]>([]);
  const [references, setReferences] = useState<MedicineReference[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [pharmacists, setPharmacists] = useState<PharmacistProfile[]>([]);
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Publish Product workflow state (Search -> Identify -> Retrieve -> Review -> Configure Inventory -> Publish)
  const [selectedRef, setSelectedRef] = useState<MedicineReference | null>(null);
  const [mrp, setMrp] = useState("100");
  const [sellingPrice, setSellingPrice] = useState("90");
  const [purchasePrice, setPurchasePrice] = useState("68");
  const [stock, setStock] = useState("50");
  const [batchNo, setBatchNo] = useState("MC-BATCH-01");
  const [expiry, setExpiry] = useState("2028-06-30");

  // Bulk importer state
  const [bulkText, setBulkText] = useState("Dolo 650\nAugmentin 625\nPan-D\nShelcal 500\nUnknownMediXYZ");
  const [importing, setImporting] = useState(false);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    const [ovRes, pRes, rRes, apRes, invRes] = await Promise.all([
      fetch("/api/admin/overview"),
      fetch("/api/products?all=true"),
      fetch("/api/medicines/references"),
      fetch("/api/admin/approvals"),
      fetch("/api/admin/inventory"),
    ]);
    const [ovJ, pJ, rJ, apJ, invJ] = await Promise.all([
      ovRes.json(),
      pRes.json(),
      rRes.json(),
      apRes.json(),
      invRes.json(),
    ]);
    if (ovJ.ok) setOverview(ovJ.data);
    if (pJ.ok) setProducts(pJ.data.products ?? []);
    if (rJ.ok) setReferences(rJ.data ?? []);
    if (apJ.ok) {
      setDoctors(apJ.data.doctors ?? []);
      setPharmacists(apJ.data.pharmacists ?? []);
    }
    if (invJ.ok) setBatches(invJ.data.batches ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const publishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRef) return;
    const res = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        referenceId: selectedRef.id,
        mrpRupees: Number(mrp),
        sellingPriceRupees: Number(sellingPrice),
        purchasePriceRupees: Number(purchasePrice),
        initialStock: Number(stock),
        batchNumber: batchNo,
        expiryDate: expiry,
        supplierId: overview?.suppliers[0]?.id ?? null,
        publishNow: true,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      flash(`Published ${selectedRef.brandName} to storefront (${json.data.sku}).`);
      setSelectedRef(null);
      await load();
    } else {
      flash(json.error?.message ?? "Publish failed");
    }
  };

  const runBulkImport = async () => {
    const names = bulkText.split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean);
    if (names.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceType: "names", names }),
      });
      const json = await res.json();
      if (json.ok) {
        flash(`Import ${json.data.jobCode}: ${json.data.succeededItems} matched, ${json.data.failedItems} unmatched.`);
        await load();
      }
    } finally {
      setImporting(false);
    }
  };

  const decideProfessional = async (
    type: "doctor" | "pharmacist",
    profileId: string,
    status: "approved" | "rejected" | "clarification_required"
  ) => {
    const res = await fetch("/api/admin/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        profileId,
        status,
        notes: `Reviewed by ${user?.fullName ?? "Admin"}`,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      flash(`Marked ${type} profile as ${status}.`);
      await load();
    }
  };

  const exportCsv = () => {
    const rows = [
      ["SKU", "Name", "Category", "MRP_INR", "Selling_INR", "Stock", "Status"].join(","),
      ...products.map((p) =>
        [
          p.sku,
          `"${p.displayName.replace(/"/g, '""')}"`,
          p.categorySlug,
          (p.mrpPaise / 100).toFixed(2),
          (p.sellingPricePaise / 100).toFixed(2),
          p.stockQuantity,
          p.publicationStatus,
        ].join(",")
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "medicart-catalogue.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const navItems = [
    { id: "overview" as const, label: "Overview", icon: LayoutDashboard },
    { id: "catalogue" as const, label: "Catalogue & Publish", icon: Package },
    { id: "import" as const, label: "Bulk Importer", icon: FileSpreadsheet },
    { id: "inventory" as const, label: "Inventory Batches", icon: Boxes },
    { id: "approvals" as const, label: `Approvals (${overview?.metrics.pendingApprovals ?? 0})`, icon: UserCheck },
    { id: "orders" as const, label: "Orders & Tracking", icon: ClipboardList },
  ];

  return (
    <div className="flex min-h-screen bg-[#F5F5F3]">
      {/* Enterprise Operations Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-border bg-surface md:flex">
        <div>
          <div className="flex h-15 items-center border-b border-border px-5">
            <Link href="/"><BrandLogo subtitle="Operations" compact /></Link>
          </div>
          <nav className="space-y-0.5 p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium transition-colors ${
                    section === item.id ? "bg-pine-soft text-pine" : "text-ink-muted hover:bg-canvas hover:text-ink"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
        <div className="border-t border-border p-4 space-y-2">
          <div className="text-xs font-medium text-ink truncate">{user?.fullName}</div>
          <div className="font-mono text-[10px] text-ink-subtle truncate">{user?.email}</div>
          <Button size="sm" variant="outline" className="w-full" onClick={() => void signOut()}>
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-15 items-center justify-between border-b border-border bg-surface px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-semibold text-ink">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
            <Badge tone="neutral">Live Local Records</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/mediscan"><Button size="sm" variant="outline"><ScanLine className="h-3.5 w-3.5" /> MediScan</Button></Link>
            <button type="button" onClick={openAssistant} className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-border bg-surface text-pine" aria-label="Assistant">
              <Sparkles className="h-3.5 w-3.5" />
            </button>
            <NotificationsPopover />
          </div>
        </header>

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-pine px-4 py-2.5 text-xs font-medium text-white shadow-lg">
            {toast}
          </div>
        )}

        <main className="flex-1 space-y-6 p-4 lg:p-6">
          {section === "overview" && overview && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: "Total Sales (Demo)", value: formatINR(overview.metrics.totalSalesPaise ?? 0), sub: `${overview.metrics.totalOrders} orders stored` },
                  { label: "Published Products", value: String(overview.metrics.publishedProducts ?? 0), sub: `${overview.metrics.totalReferences} shared references` },
                  { label: "Low Stock Alerts", value: String(overview.metrics.lowStockCount ?? 0), sub: `${overview.metrics.expiringSoonCount} batches expiring ≤ 90d` },
                  { label: "Pending Approvals", value: String(overview.metrics.pendingApprovals ?? 0), sub: `${overview.metrics.openTickets} open support tickets` },
                ].map((stat) => (
                  <Panel key={stat.label} className="p-4">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">{stat.label}</p>
                    <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">{stat.value}</p>
                    <p className="mt-1 text-xs text-ink-muted">{stat.sub}</p>
                  </Panel>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <Panel className="p-5 lg:col-span-7">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Revenue by Category (INR · Computed from Stored Orders)
                  </h2>
                  <div className="mt-4 h-64">
                    {overview.categoryRevenue.length === 0 ? (
                      <div className="flex h-full items-center justify-center text-xs text-ink-subtle">No order revenue data yet.</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview.categoryRevenue}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E4E2DA" />
                          <XAxis dataKey="category" tick={{ fontSize: 11, fill: "#575650" }} />
                          <YAxis tick={{ fontSize: 11, fill: "#575650" }} />
                          <Tooltip />
                          <Bar dataKey="rupees" fill="#1C3A2E" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </Panel>

                <Panel className="p-5 lg:col-span-5">
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Attention Required
                  </h2>
                  <div className="space-y-2.5">
                    {overview.pendingDoctors.map((d) => (
                      <div key={d.id} className="flex items-center justify-between rounded-md border border-border bg-canvas px-3 py-2 text-xs">
                        <div>
                          <div className="font-semibold text-ink">{d.fullName}</div>
                          <div className="text-ink-subtle">Doctor · {d.specialization}</div>
                        </div>
                        <Button size="sm" onClick={() => setSection("approvals")}>Review</Button>
                      </div>
                    ))}
                    {overview.lowStockProducts.map((p) => (
                      <div key={p.id} className="flex items-center justify-between rounded-md border border-[#ebd7a7] bg-amber-soft px-3 py-2 text-xs">
                        <div>
                          <div className="font-semibold text-ink">{p.displayName}</div>
                          <div className="font-mono text-[10.5px] text-amber">Stock: {p.stockQuantity - p.reservedQuantity}</div>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => setSection("inventory")}>Batches</Button>
                      </div>
                    ))}
                  </div>
                </Panel>
              </div>
            </>
          )}

          {section === "catalogue" && (
            <div className="space-y-6">
              <Panel className="p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">
                      Medicine Publisher: Search → Identify → Retrieve → Review → Configure → Publish
                    </h2>
                    <p className="text-xs text-ink-muted">Commercial pricing, stock, batch, and expiry always require explicit manual entry.</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> Export CSV</Button>
                </div>

                <MedicineIntelligenceBar
                  compact
                  placeholder="Search reference library or external sources to publish…"
                  onSelect={(item) => setSelectedRef(item.reference)}
                  renderActions={(item) => (
                    <Button size="sm" onClick={() => setSelectedRef(item.reference)}>
                      Configure Inventory
                    </Button>
                  )}
                />

                {selectedRef && (
                  <form onSubmit={(e) => void publishProduct(e)} className="mt-4 rounded-lg border border-pine-border bg-pine-soft/40 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-pine">
                        Publishing: {selectedRef.canonicalName} ({selectedRef.saltComposition})
                      </span>
                      <button type="button" onClick={() => setSelectedRef(null)} className="text-xs text-ink-muted hover:text-ink">Cancel</button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                      <div><Label>MRP (₹)</Label><Input type="number" step="0.01" required value={mrp} onChange={(e) => setMrp(e.target.value)} className="mt-1 h-8 text-xs font-mono" /></div>
                      <div><Label>Selling Price (₹)</Label><Input type="number" step="0.01" required value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} className="mt-1 h-8 text-xs font-mono" /></div>
                      <div><Label>Purchase (₹)</Label><Input type="number" step="0.01" required value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} className="mt-1 h-8 text-xs font-mono" /></div>
                      <div><Label>Stock Qty</Label><Input type="number" required value={stock} onChange={(e) => setStock(e.target.value)} className="mt-1 h-8 text-xs font-mono" /></div>
                      <div><Label>Batch No.</Label><Input required value={batchNo} onChange={(e) => setBatchNo(e.target.value)} className="mt-1 h-8 text-xs font-mono" /></div>
                      <div><Label>Expiry Date</Label><Input type="date" required value={expiry} onChange={(e) => setExpiry(e.target.value)} className="mt-1 h-8 text-xs font-mono" /></div>
                    </div>
                    <Button type="submit" size="sm">Publish to Storefront</Button>
                  </form>
                )}
              </Panel>

              <Panel className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="border-b border-border bg-canvas font-mono text-[10px] uppercase text-ink-subtle">
                    <tr>
                      <th className="px-4 py-3">SKU</th>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Class</th>
                      <th className="px-4 py-3">MRP / Sell</th>
                      <th className="px-4 py-3">Avail / Rsv</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {products.map((p) => (
                      <tr key={p.id} className="hover:bg-canvas/60">
                        <td className="px-4 py-3 font-mono text-[11px] text-ink-muted">{p.sku}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{p.displayName}</div>
                          <div className="text-[11px] text-ink-subtle">{p.manufacturerName}</div>
                        </td>
                        <td className="px-4 py-3"><PrescriptionBadge cls={p.prescriptionClass} /></td>
                        <td className="px-4 py-3 font-mono tabular-nums">{formatINR(p.mrpPaise)} / <strong className="text-pine">{formatINR(p.sellingPricePaise)}</strong></td>
                        <td className="px-4 py-3 font-mono tabular-nums">{p.stockQuantity - p.reservedQuantity} / {p.reservedQuantity}</td>
                        <td className="px-4 py-3"><Badge tone={p.publicationStatus === "published" ? "pine" : "neutral"}>{p.publicationStatus}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>

              <Panel className="p-4">
                <p className="text-xs text-ink-muted">
                  Total shared references in local library: <strong className="font-mono text-ink">{references.length}</strong> (including unpublished reference-only entries like Glycomet 500 SR).
                </p>
              </Panel>
            </div>
          )}

          {section === "import" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <Panel className="p-5 lg:col-span-5 space-y-3">
                <h2 className="text-sm font-semibold text-ink">Batch Medicine Importer</h2>
                <p className="text-xs text-ink-muted">Enter medicine names (one per line or comma-separated) to match against local references and configured providers with duplicate detection.</p>
                <Textarea rows={7} value={bulkText} onChange={(e) => setBulkText(e.target.value)} className="font-mono text-xs" />
                <Button onClick={() => void runBulkImport()} disabled={importing} className="w-full">
                  {importing ? "Running Intelligence Import…" : "Run Import Job"}
                </Button>
              </Panel>
              <Panel className="p-5 lg:col-span-7 space-y-3">
                <h2 className="text-sm font-semibold text-ink">Recent Import Jobs</h2>
                {(overview?.recentImports ?? []).length === 0 ? (
                  <p className="text-xs text-ink-muted">No import jobs executed yet.</p>
                ) : (
                  overview?.recentImports.map((job) => (
                    <div key={job.id} className="rounded-lg border border-border bg-canvas p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-ink">{job.jobCode}</span>
                        <Badge tone="pine">{job.succeededItems}/{job.totalItems} matched</Badge>
                      </div>
                      <div className="mt-2 space-y-1">
                        {job.items.map((it, i) => (
                          <div key={i} className="flex items-center justify-between text-[11px]">
                            <span className="text-ink">{it.inputName}</span>
                            <span className={it.status === "matched" ? "text-pine" : it.status === "duplicate" ? "text-amber" : "text-vermilion"}>
                              {it.status} {it.matchedName ? `→ ${it.matchedName}` : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </Panel>
            </div>
          )}

          {section === "inventory" && (
            <Panel className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="border-b border-border bg-canvas font-mono text-[10px] uppercase text-ink-subtle">
                  <tr>
                    <th className="px-4 py-3">Batch</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Available</th>
                    <th className="px-4 py-3">Reserved</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {batches.map((b) => {
                    const p = products.find((prod) => prod.id === b.productId);
                    return (
                      <tr key={b.id}>
                        <td className="px-4 py-3 font-mono text-[11px] text-ink">{b.batchNumber}</td>
                        <td className="px-4 py-3 text-ink">{p?.displayName ?? b.productId}</td>
                        <td className="px-4 py-3 font-mono text-[11px]">{b.expiryDate}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">{b.quantityAvailable}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">{b.quantityReserved}</td>
                        <td className="px-4 py-3"><Badge tone={b.status === "active" ? "pine" : "amber"}>{b.status}</Badge></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Panel>
          )}

          {section === "approvals" && (
            <div className="space-y-6">
              <div>
                <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">Doctor Verification Queue</h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {doctors.map((d) => (
                    <Panel key={d.id} className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-ink">{d.fullName}</div>
                          <div className="text-xs text-pine">{d.specialization} · {d.qualification}</div>
                          <div className="mt-1 font-mono text-[10.5px] text-ink-subtle">{d.registrationNumber} · {d.medicalCouncil}</div>
                        </div>
                        <Badge tone={d.verificationStatus === "approved" ? "pine" : d.verificationStatus === "rejected" ? "vermilion" : "amber"}>
                          {d.verificationStatus}
                        </Badge>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button size="sm" onClick={() => void decideProfessional("doctor", d.id, "approved")}><CheckCircle2 className="h-3.5 w-3.5" /> Approve</Button>
                        <Button size="sm" variant="secondary" onClick={() => void decideProfessional("doctor", d.id, "clarification_required")}>Clarify</Button>
                        <Button size="sm" variant="danger" onClick={() => void decideProfessional("doctor", d.id, "rejected")}><XCircle className="h-3.5 w-3.5" /> Reject</Button>
                      </div>
                    </Panel>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">Pharmacist Verification Queue</h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {pharmacists.map((ph) => (
                    <Panel key={ph.id} className="p-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-sm font-semibold text-ink">{ph.fullName}</div>
                          <div className="text-xs text-ink-muted">{ph.qualification} · {ph.experienceYears} yrs</div>
                          <div className="mt-1 font-mono text-[10.5px] text-ink-subtle">{ph.registrationNumber} · {ph.registrationCouncil}</div>
                        </div>
                        <Badge tone={ph.verificationStatus === "approved" ? "pine" : "amber"}>{ph.verificationStatus}</Badge>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button size="sm" onClick={() => void decideProfessional("pharmacist", ph.id, "approved")}>Approve</Button>
                        <Button size="sm" variant="danger" onClick={() => void decideProfessional("pharmacist", ph.id, "rejected")}>Reject</Button>
                      </div>
                    </Panel>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === "orders" && (
            <Panel className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="border-b border-border bg-canvas font-mono text-[10px] uppercase text-ink-subtle">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Total (INR)</th>
                    <th className="px-4 py-3">Rx</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(overview?.recentOrders ?? []).map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-ink">{o.orderNumber}</td>
                      <td className="px-4 py-3">{o.addressSnapshot.recipientName}</td>
                      <td className="px-4 py-3">{o.items.length}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{formatINR(o.totalPaise)}</td>
                      <td className="px-4 py-3">{o.prescriptionStatus}</td>
                      <td className="px-4 py-3"><Badge tone={o.status === "delivered" ? "pine" : "amber"}>{o.status.replace(/_/g, " ")}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}
        </main>
      </div>
    </div>
  );
}
