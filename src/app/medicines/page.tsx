import React from "react";
import Link from "next/link";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { repos } from "@/server/repositories";
import { formatINR } from "@/lib/utils";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { PrescriptionBadge } from "@/components/primitives/ui";
import { MedicineIntelligenceBar } from "@/components/intelligence/MedicineIntelligenceBar";

export const dynamic = "force-dynamic";

export default async function MedicinesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  await ensureBootstrapped();
  const sp = await searchParams;
  const activeCat = sp.category ?? "all";
  const [products, categories] = await Promise.all([
    repos.medicineProducts.findAll({
      filter: (p) =>
        p.publicationStatus === "published" &&
        (activeCat === "all" || p.categorySlug === activeCat),
      search: sp.q ?? "",
      searchFields: ["displayName", "saltComposition", "manufacturerName"],
      sortBy: "displayName",
      sortOrder: "asc",
    }),
    repos.categories.findAll({ sortBy: "displayOrder", sortOrder: "asc" }),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="font-serif text-4xl text-ink">Medicines & Healthcare Products</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Verified local catalogue backed by persistent JSON inventory batches.
          </p>
        </div>

        <MedicineIntelligenceBar compact className="mb-6 max-w-2xl" />

        <div className="mb-6 flex flex-wrap gap-2">
          <Link
            href="/medicines"
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
              activeCat === "all"
                ? "border-pine bg-pine text-white"
                : "border-border bg-surface text-ink-muted hover:border-pine"
            }`}
          >
            All ({products.length})
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/medicines?category=${cat.slug}`}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                activeCat === cat.slug
                  ? "border-pine bg-pine text-white"
                  : "border-border bg-surface text-ink-muted hover:border-pine"
              }`}
            >
              {cat.name}
            </Link>
          ))}
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <Link
              key={product.id}
              href={`/medicines/${product.id}`}
              className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-all hover:border-pine"
            >
              <div className="aspect-[4/3] overflow-hidden border-b border-border bg-stone">
                {product.imageUrl && (
                  <img
                    src={product.imageUrl}
                    alt={product.displayName}
                    className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
                  />
                )}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink line-clamp-2">{product.displayName}</h2>
                  <PrescriptionBadge cls={product.prescriptionClass} />
                </div>
                <p className="mt-1 text-xs text-ink-muted line-clamp-1">{product.saltComposition}</p>
                <p className="mt-0.5 text-[11px] text-ink-subtle">{product.manufacturerName}</p>
                <div className="mt-auto flex items-baseline justify-between border-t border-border pt-3 mt-4">
                  <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                    {formatINR(product.sellingPricePaise)}
                  </span>
                  <span className="text-[11px] text-pine">
                    {product.stockQuantity - product.reservedQuantity > 0
                      ? `${product.stockQuantity - product.reservedQuantity} in stock`
                      : "Out of stock"}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
