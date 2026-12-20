"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Heart,
  Info,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import type { MedicineProduct, MedicineReference } from "@/types/domain";
import { formatINR, formatIST } from "@/lib/utils";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { Badge, Button, Panel, PrescriptionBadge } from "@/components/primitives/ui";
import { useAuth } from "@/components/shared/AppProviders";

export default function MedicineDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [product, setProduct] = useState<MedicineProduct | null>(null);
  const [reference, setReference] = useState<MedicineReference | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/products/${params.id}`);
        const json = await res.json();
        if (json.ok) {
          setProduct(json.data.product);
          setReference(json.data.reference);
        }
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [params.id]);

  const addToCart = async () => {
    if (!product) return;
    if (!user) {
      router.push(`/sign-in?next=/medicines/${params.id}`);
      return;
    }
    const res = await fetch("/api/cart", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: product.id, quantity: qty }),
    });
    const json = await res.json();
    setMessage(
      json.ok
        ? `Added ${qty} × ${product.displayName} to your cart.`
        : json.error?.message ?? "Could not update cart."
    );
  };

  const requestAvailability = async () => {
    if (!user) {
      router.push(`/sign-in?next=/medicines/${params.id}`);
      return;
    }
    const res = await fetch("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: `Availability Request: ${reference?.brandName}`,
        category: "medicine_request",
        message: `Please notify me when ${reference?.canonicalName} (${reference?.strength}) is published and stocked.`,
      }),
    });
    const json = await res.json();
    setMessage(
      json.ok
        ? `Availability request submitted (${json.data.ticketNumber}). Administrators have been notified.`
        : json.error?.message ?? "Request failed."
    );
  };

  const toggleWishlist = async () => {
    if (!product) return;
    if (!user) {
      router.push(`/sign-in?next=/medicines/${params.id}`);
      return;
    }
    const res = await fetch("/api/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: product.id }),
    });
    const json = await res.json();
    if (json.ok) {
      setMessage(json.data.saved ? "Saved to wishlist." : "Removed from wishlist.");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Link
          href="/medicines"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to catalogue
        </Link>

        {loading ? (
          <Panel className="p-12 text-center text-sm text-ink-muted">Loading reference details…</Panel>
        ) : !reference ? (
          <Panel className="p-12 text-center text-sm text-ink-muted">Medicine record not found.</Panel>
        ) : (
          <div className="space-y-8">
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-xl border border-border bg-stone">
                  {reference.imageUrl ? (
                    <img
                      src={reference.imageUrl}
                      alt={reference.canonicalName}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center font-mono text-xs text-ink-subtle">
                      NO VERIFIED IMAGE
                    </div>
                  )}
                </div>
                {reference.imageAttribution && (
                  <p className="mt-2 text-[11px] text-ink-subtle">{reference.imageAttribution}</p>
                )}
              </div>

              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-center gap-2">
                  <PrescriptionBadge cls={reference.prescriptionClass} />
                  {reference.isVerifiedReference ? (
                    <Badge tone="pine">
                      <CheckCircle2 className="h-3 w-3" /> Verified Local {reference.marketPriority} Ref
                    </Badge>
                  ) : (
                    <Badge tone="cobalt">{reference.marketPriority} External Source</Badge>
                  )}
                  {reference.rxNormCui && (
                    <Badge tone="neutral">RxCUI {reference.rxNormCui}</Badge>
                  )}
                </div>

                <h1 className="mt-3 font-serif text-3xl text-ink sm:text-4xl">
                  {reference.canonicalName}
                </h1>
                <p className="mt-2 text-sm font-medium text-pine">{reference.saltComposition}</p>
                <p className="mt-1 text-xs text-ink-muted">
                  Manufactured by <strong className="text-ink">{reference.manufacturer}</strong> · {reference.dosageForm} · {reference.packageSize}
                </p>

                <Panel className="mt-6 p-5">
                  {product ? (
                    <>
                      <div className="flex flex-wrap items-baseline justify-between gap-4">
                        <div className="flex items-baseline gap-3">
                          <span className="font-mono text-3xl font-semibold text-ink tabular-nums">
                            {formatINR(product.sellingPricePaise)}
                          </span>
                          {product.mrpPaise > product.sellingPricePaise && (
                            <span className="font-mono text-sm text-ink-subtle line-through tabular-nums">
                              MRP {formatINR(product.mrpPaise)}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-medium text-pine">
                          {product.stockQuantity - product.reservedQuantity > 0
                            ? `${product.stockQuantity - product.reservedQuantity} units available`
                            : "Currently out of stock"}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        <div className="flex items-center rounded-md border border-border bg-canvas">
                          <button
                            type="button"
                            className="px-3 py-1.5 text-sm"
                            onClick={() => setQty((q) => Math.max(1, q - 1))}
                          >
                            −
                          </button>
                          <span className="w-8 text-center font-mono text-sm tabular-nums">{qty}</span>
                          <button
                            type="button"
                            className="px-3 py-1.5 text-sm"
                            onClick={() => setQty((q) => Math.min(20, q + 1))}
                          >
                            +
                          </button>
                        </div>
                        <Button
                          onClick={() => void addToCart()}
                          disabled={product.stockQuantity - product.reservedQuantity <= 0}
                        >
                          <ShoppingBag className="h-4 w-4" /> Add to Cart
                        </Button>
                        <Button variant="outline" size="icon" onClick={() => void toggleWishlist()} aria-label="Save to wishlist">
                          <Heart className="h-4 w-4" />
                        </Button>
                        <Link href="/customer">
                          <Button variant="secondary" size="sm">Open Store Checkout</Button>
                        </Link>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-start gap-2.5 text-xs text-ink-muted">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-cobalt" />
                        <span>
                          This medicine exists in the shared Reference Library but is not currently published as a purchasable item. You may request availability below.
                        </span>
                      </div>
                      <Button onClick={() => void requestAvailability()}>
                        Request Product Availability
                      </Button>
                    </div>
                  )}

                  {message && (
                    <div className="mt-3 rounded-md border border-pine-border bg-pine-soft px-3 py-2 text-xs text-pine">
                      {message}
                    </div>
                  )}
                </Panel>

                <p className="mt-5 text-sm leading-relaxed text-ink-muted">{reference.description}</p>
              </div>
            </div>

            {/* Structured Clinical Reference Information */}
            <div className="grid gap-5 md:grid-cols-2">
              <Panel className="p-5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-pine">
                  General Approved Uses
                </h2>
                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-muted">
                  {reference.approvedUses.length > 0
                    ? reference.approvedUses.map((u, i) => <li key={i}>{u}</li>)
                    : <li>Not specified in source record.</li>}
                </ul>
              </Panel>
              <Panel className="p-5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-vermilion">
                  Warnings & Contraindications
                </h2>
                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-muted">
                  {[...reference.warnings, ...reference.contraindications].length > 0
                    ? [...reference.warnings, ...reference.contraindications].map((w, i) => (
                        <li key={i}>{w}</li>
                      ))
                    : <li>Refer to printed manufacturer leaflet.</li>}
                </ul>
              </Panel>
              <Panel className="p-5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
                  Known Side Effects
                </h2>
                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-muted">
                  {reference.sideEffects.length > 0
                    ? reference.sideEffects.map((s, i) => <li key={i}>{s}</li>)
                    : <li>No side effects recorded in local dataset.</li>}
                </ul>
              </Panel>
              <Panel className="p-5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
                  Storage & Field Provenance
                </h2>
                <p className="mt-2 text-xs text-ink-muted">{reference.storageInstructions}</p>
                <div className="mt-3 space-y-1.5 border-t border-border pt-3">
                  {Object.entries(reference.fieldProvenance).map(([field, prov]) => (
                    <div key={field} className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-ink-subtle">{field}</span>
                      <span className="inline-flex items-center gap-1 text-ink-muted">
                        <ShieldCheck className="h-3 w-3 text-pine" />
                        {prov.sourceName}
                      </span>
                    </div>
                  ))}
                  <p className="pt-1 font-mono text-[10px] text-ink-subtle">
                    Last retrieved: {formatIST(reference.lastRetrievedAt)}
                  </p>
                </div>
              </Panel>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-[#ebd7a7] bg-amber-soft px-4 py-3 text-xs text-amber">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                General reference information only. Does not replace medical advice or clinician prescribing instructions.
              </span>
            </div>
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
