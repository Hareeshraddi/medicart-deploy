"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  LogOut,
  Package,
  RotateCw,
  ScanLine,
  Sparkles,
  XCircle,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { MedicineProduct, Order, Prescription } from "@/types/domain";
import { formatINR } from "@/lib/utils";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { Badge, Button, EmptyState, Label, Panel, Textarea } from "@/components/primitives/ui";
import { NotificationsPopover } from "@/components/shared/NotificationsPopover";
import { useAuth } from "@/components/shared/AppProviders";

export function PharmacistExperience() {
  const { user, pharmacistProfile, signOut, openAssistant } = useAuth();
  const [mode, setMode] = useState<"review" | "fulfil" | "alerts">("review");
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<MedicineProduct[]>([]);
  const [selectedRxId, setSelectedRxId] = useState("");
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [rxRes, oRes, pRes] = await Promise.all([
      fetch("/api/prescriptions"),
      fetch("/api/orders"),
      fetch("/api/products?all=true"),
    ]);
    const [rxJ, oJ, pJ] = await Promise.all([rxRes.json(), oRes.json(), pRes.json()]);
    if (rxJ.ok) {
      const list = rxJ.data ?? [];
      setPrescriptions(list);
      if (list[0] && !selectedRxId) setSelectedRxId(list[0].id);
    }
    if (oJ.ok) setOrders(oJ.data ?? []);
    if (pJ.ok) setProducts(pJ.data.products ?? []);
  }, [selectedRxId]);

  useEffect(() => {
    void load();
  }, [load]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const selectedRx = prescriptions.find((r) => r.id === selectedRxId) ?? null;
  const approved = !pharmacistProfile || pharmacistProfile.verificationStatus === "approved";

  const submitDecision = async (decision: "approved" | "rejected" | "clarification_required") => {
    if (!selectedRx) return;
    if (!reason.trim()) {
      flash("Enter a review reason before recording your decision.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/prescriptions/${selectedRx.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason, reviewNotes: notes }),
      });
      const json = await res.json();
      if (!json.ok) {
        flash(json.error?.message ?? "Decision failed");
        return;
      }
      flash(`Recorded "${decision.replace(/_/g, " ")}" for ${selectedRx.prescriptionCode}.`);
      setReason("");
      setNotes("");
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  const fulfilOrder = async (orderId: string, action: "pack" | "dispatch" | "deliver") => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (json.ok) {
      flash(`Order updated (${action}).`);
      await load();
    } else {
      flash(json.error?.message ?? "Order action failed");
    }
  };

  const lowStock = products.filter((p) => p.stockQuantity - p.reservedQuantity <= p.lowStockThreshold);

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F3EF]">
      {/* Top Operational Workflow Studio Bar */}
      <header className="flex h-15 items-center justify-between border-b border-border bg-surface px-4 lg:px-6">
        <div className="flex items-center gap-6">
          <Link href="/"><BrandLogo subtitle="Pharmacy Studio" compact /></Link>
          <div className="hidden items-center gap-1 rounded-md border border-border bg-canvas p-0.5 sm:flex">
            {[
              { id: "review" as const, label: `Rx Queue (${prescriptions.filter((r) => ["pending_review", "issued"].includes(r.status)).length})` },
              { id: "fulfil" as const, label: `Fulfilment (${orders.filter((o) => !["delivered", "cancelled"].includes(o.status)).length})` },
              { id: "alerts" as const, label: `Low Stock (${lowStock.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMode(t.id)}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                  mode === t.id ? "bg-pine text-white" : "text-ink-muted hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/mediscan"><Button size="sm" variant="outline"><ScanLine className="h-3.5 w-3.5" /> MediScan</Button></Link>
          <button type="button" onClick={openAssistant} className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-border bg-surface text-pine" aria-label="Assistant">
            <Sparkles className="h-3.5 w-3.5" />
          </button>
          <NotificationsPopover />
          <span className="hidden text-xs text-ink-muted md:inline">{user?.fullName}</span>
          <Button size="icon" variant="ghost" onClick={() => void signOut()} aria-label="Sign out"><LogOut className="h-4 w-4" /></Button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-pine px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {!approved && (
        <div className="flex items-center gap-2 border-b border-[#ebd7a7] bg-amber-soft px-6 py-2 text-xs text-amber">
          <AlertTriangle className="h-4 w-4" />
          Pharmacist profile status: <strong>{pharmacistProfile?.verificationStatus}</strong>. Admin approval required before finalizing reviews.
        </div>
      )}

      {/* Split-View Document-First Review Studio */}
      {mode === "review" && (
        <div className="grid flex-1 lg:grid-cols-12">
          {/* Left Queue */}
          <aside className="border-b border-border bg-surface p-3 lg:col-span-3 lg:border-b-0 lg:border-r">
            <h2 className="mb-2.5 px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
              Prescription Queue ({prescriptions.length})
            </h2>
            <div className="space-y-1.5">
              {prescriptions.map((rx) => (
                <button
                  key={rx.id}
                  type="button"
                  onClick={() => {
                    setSelectedRxId(rx.id);
                    setZoom(1);
                    setRotation(0);
                  }}
                  className={`w-full rounded-md border p-3 text-left transition-colors ${
                    selectedRxId === rx.id ? "border-pine bg-pine-soft/60" : "border-border bg-canvas hover:border-border-strong"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">{rx.prescriptionCode}</span>
                    <Badge tone={rx.status === "approved" ? "pine" : rx.status === "rejected" ? "vermilion" : "amber"}>
                      {rx.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink">{rx.patientName}</p>
                  <p className="text-[10.5px] text-ink-subtle">{rx.source} · {rx.doctorName}</p>
                </button>
              ))}
            </div>
          </aside>

          {/* Center Document Viewer with Zoom & Rotation */}
          <section className="flex flex-col border-b border-border bg-[#E9E7E0] lg:col-span-5 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2">
              <span className="font-mono text-[11px] text-ink-muted">
                {selectedRx ? `${selectedRx.prescriptionCode} · ${selectedRx.source.toUpperCase()}` : "Viewer"}
              </span>
              <div className="flex items-center gap-1">
                <Button size="icon" variant="ghost" onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))} aria-label="Zoom out"><ZoomOut className="h-3.5 w-3.5" /></Button>
                <span className="font-mono text-[10px] w-10 text-center">{Math.round(zoom * 100)}%</span>
                <Button size="icon" variant="ghost" onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))} aria-label="Zoom in"><ZoomIn className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="ghost" onClick={() => setRotation((r) => (r + 90) % 360)} aria-label="Rotate"><RotateCw className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto p-6">
              {!selectedRx ? (
                <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="Select a prescription" description="Choose an item from the queue to inspect." />
              ) : selectedRx.source === "uploaded" && selectedRx.documentStoragePath ? (
                <div style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }} className="transition-transform">
                  {selectedRx.mimeType?.startsWith("image/") ? (
                    <img
                      src={`/api/documents/download?path=${encodeURIComponent(selectedRx.documentStoragePath)}`}
                      alt="Uploaded prescription"
                      className="max-h-[480px] rounded border border-border-strong bg-white shadow-lg"
                    />
                  ) : (
                    <iframe
                      title="Uploaded PDF prescription"
                      src={`/api/documents/download?path=${encodeURIComponent(selectedRx.documentStoragePath)}`}
                      className="h-[520px] w-[420px] rounded border border-border-strong bg-white shadow-lg"
                    />
                  )}
                </div>
              ) : (
                <div
                  style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
                  className="w-full max-w-md rounded-lg border border-border-strong bg-white p-6 shadow-md transition-transform"
                >
                  <div className="flex items-start justify-between border-b border-border pb-3">
                    <div>
                      <p className="font-mono text-xs font-bold tracking-wider text-pine">MEDICART CLINICAL</p>
                      <h3 className="text-sm font-semibold text-ink">{selectedRx.doctorName}</h3>
                      <p className="font-mono text-[10px] text-ink-subtle">{selectedRx.doctorRegistrationNumber}</p>
                    </div>
                    <span className="font-mono text-[10px] text-ink-muted">{selectedRx.issuedDate}</span>
                  </div>
                  <p className="mt-3 text-xs text-ink"><strong>Patient:</strong> {selectedRx.patientName}</p>
                  <div className="mt-4 space-y-2.5">
                    {selectedRx.medicines.map((m, i) => (
                      <div key={i} className="rounded border border-border bg-canvas p-2.5 text-xs">
                        <div className="font-semibold text-ink">{i + 1}. {m.medicineName} ({m.strength})</div>
                        <div className="text-[11px] text-ink-muted">{m.dosage} · {m.frequency} · {m.duration}</div>
                        {m.instructions && <div className="text-[10.5px] text-ink-subtle">{m.instructions}</div>}
                      </div>
                    ))}
                  </div>
                  {selectedRx.generalAdvice && (
                    <p className="mt-4 text-[11px] text-ink-muted"><strong>Advice:</strong> {selectedRx.generalAdvice}</p>
                  )}
                  <p className="mt-4 border-t border-border pt-2 font-mono text-[9.5px] text-ink-subtle">
                    Ref Hash: {selectedRx.verificationHash}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Right Panel: Matching & Decision Controls */}
          <aside className="flex flex-col justify-between bg-surface p-5 lg:col-span-4">
            <div className="space-y-4">
              <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                Inventory Matching &amp; Verification
              </h2>
              {selectedRx?.medicines.map((m, i) => {
                const match = products.find(
                  (p) =>
                    (m.referenceId && p.referenceId === m.referenceId) ||
                    p.displayName.toLowerCase().includes((m.medicineName.split(" ")[0] ?? "").toLowerCase())
                );
                const avail = match ? match.stockQuantity - match.reservedQuantity : 0;
                return (
                  <div key={i} className="rounded-lg border border-border bg-canvas p-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">{m.medicineName}</span>
                      <Badge tone={avail > 0 ? "pine" : "vermilion"}>
                        {avail > 0 ? `${avail} avail` : "No stock"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {match ? `${match.sku} · ${formatINR(match.sellingPricePaise)}` : "Manual review / catalogue request"}
                    </p>
                  </div>
                );
              })}

              <div className="space-y-3 border-t border-border pt-4">
                <div>
                  <Label>Decision Reason (Required)</Label>
                  <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Valid clinician signature, strength & stock verified." className="mt-1 text-xs" />
                </div>
                <div>
                  <Label>Internal Review Notes (optional)</Label>
                  <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Batch notes or clarification items…" className="mt-1 text-xs" />
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2 border-t border-border pt-4">
              <Button size="sm" disabled={submitting || !approved || !selectedRx} onClick={() => void submitDecision("approved")}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </Button>
              <Button size="sm" variant="secondary" disabled={submitting || !approved || !selectedRx} onClick={() => void submitDecision("clarification_required")}>
                Clarify
              </Button>
              <Button size="sm" variant="danger" disabled={submitting || !approved || !selectedRx} onClick={() => void submitDecision("rejected")}>
                <XCircle className="h-3.5 w-3.5" /> Reject
              </Button>
            </div>
          </aside>
        </div>
      )}

      {mode === "fulfil" && (
        <main className="mx-auto w-full max-w-6xl space-y-3 p-6">
          <h1 className="font-serif text-3xl text-ink">Order Fulfilment Queue</h1>
          {orders.map((ord) => (
            <Panel key={ord.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-ink">{ord.orderNumber}</span>
                  <Badge tone={ord.status === "delivered" ? "pine" : ord.status === "awaiting_rx_review" ? "vermilion" : "amber"}>
                    {ord.status.replace(/_/g, " ")}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{ord.items.length} item(s) · {formatINR(ord.totalPaise)} · Rx: {ord.prescriptionStatus}</p>
              </div>
              <div className="flex gap-2">
                {ord.status === "confirmed" && (
                  <Button size="sm" onClick={() => void fulfilOrder(ord.id, "pack")}><Package className="h-3.5 w-3.5" /> Deduct &amp; Pack</Button>
                )}
                {ord.status === "packing" && (
                  <Button size="sm" variant="outline" onClick={() => void fulfilOrder(ord.id, "dispatch")}>Dispatch</Button>
                )}
                {ord.status === "out_for_delivery" && (
                  <Button size="sm" variant="subtle" onClick={() => void fulfilOrder(ord.id, "deliver")}>Mark Delivered</Button>
                )}
              </div>
            </Panel>
          ))}
        </main>
      )}

      {mode === "alerts" && (
        <main className="mx-auto w-full max-w-6xl space-y-3 p-6">
          <h1 className="font-serif text-3xl text-ink">Low-Stock Alerts</h1>
          {lowStock.length === 0 ? (
            <Panel className="p-8 text-center text-xs text-ink-muted">All published medicines are above low-stock thresholds.</Panel>
          ) : (
            lowStock.map((p) => (
              <Panel key={p.id} className="flex items-center justify-between p-4 border-[#ebd7a7] bg-amber-soft/50">
                <div>
                  <div className="text-sm font-semibold text-ink">{p.displayName}</div>
                  <div className="font-mono text-xs text-amber">{p.sku} · Available: {p.stockQuantity - p.reservedQuantity} (threshold {p.lowStockThreshold})</div>
                </div>
                <Badge tone="amber">Reorder Alert</Badge>
              </Panel>
            ))
          )}
        </main>
      )}
    </div>
  );
}
