"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import type { IntelligenceResponse, IntelligenceSearchResult } from "@/types/domain";
import { cn, formatINR } from "@/lib/utils";
import { Badge, Button, PrescriptionBadge } from "@/components/primitives/ui";

interface MedicineIntelligenceBarProps {
  placeholder?: string;
  initialQuery?: string;
  autoFocus?: boolean;
  compact?: boolean;
  showProviderStatus?: boolean;
  onSelect?: (result: IntelligenceSearchResult) => void;
  renderActions?: (result: IntelligenceSearchResult) => React.ReactNode;
  className?: string;
}

export function MedicineIntelligenceBar({
  placeholder = "Type any medicine, salt, or barcode (e.g. Dolo 650, Augmentin, Pan-D)…",
  initialQuery = "",
  autoFocus = false,
  compact = false,
  showProviderStatus = true,
  onSelect,
  renderActions,
  className,
}: MedicineIntelligenceBarProps) {
  const [query, setQuery] = useState(initialQuery);
  const [data, setData] = useState<IntelligenceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const runSearch = async (raw: string, refresh = false) => {
    const trimmed = raw.trim();
    if (trimmed.length < 2) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);

    try {
      const url = `/api/intelligence/search?q=${encodeURIComponent(trimmed)}${
        refresh ? "&refresh=true" : ""
      }`;
      const res = await fetch(url, { signal: controller.signal });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Unable to search medicine intelligence");
      } else {
        setData(json.data);
        setOpen(true);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError("Intelligence service unreachable. Local catalogue may still be browsed.");
      }
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.trim().length >= 2) {
        void runSearch(query, false);
      } else {
        setData(null);
        setOpen(false);
      }
    }, 240);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className={cn("relative w-full", className)}>
      <div className="relative flex items-center rounded-lg border border-border-strong bg-surface shadow-xs transition-all focus-within:border-pine focus-within:ring-3 focus-within:ring-pine/10">
        <Search className="ml-3.5 h-4 w-4 shrink-0 text-ink-subtle" />
        <input
          type="text"
          value={query}
          autoFocus={autoFocus}
          onFocus={() => data && setOpen(true)}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label="Automatic medicine intelligence search"
          className={cn(
            "w-full bg-transparent px-3 text-ink placeholder:text-ink-subtle focus:outline-none",
            compact ? "h-9.5 text-sm" : "h-12 text-[15px]"
          )}
        />
        <div className="mr-2 flex items-center gap-1">
          {loading && <Loader2 className="h-4 w-4 animate-spin text-pine" />}
          {query && !loading && (
            <>
              <button
                type="button"
                onClick={() => void runSearch(query, true)}
                title="Refresh from configured providers"
                className="rounded p-1.5 text-ink-subtle hover:bg-stone hover:text-ink"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setData(null);
                  setOpen(false);
                }}
                title="Clear search"
                className="rounded p-1.5 text-ink-subtle hover:bg-stone hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <Link
            href="/mediscan"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-canvas px-2.5 text-xs font-medium text-ink transition-colors hover:border-pine hover:text-pine"
          >
            <ScanLine className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">MediScan</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="mt-2 rounded-md border border-[#ecc4b5] bg-vermilion-soft px-3 py-2 text-xs text-vermilion">
          {error}
        </div>
      )}

      {open && data && (
        <div className="mt-2 overflow-hidden rounded-xl border border-border-strong bg-surface shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas px-4 py-2">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-pine" />
              <span>
                Detected{" "}
                <strong className="font-semibold text-ink">{data.results.length}</strong>{" "}
                match{data.results.length === 1 ? "" : "es"} for{" "}
                <span className="font-mono text-ink">&ldquo;{data.query}&rdquo;</span>
              </span>
              {data.cached && <Badge tone="cobalt">Cached</Badge>}
            </div>
            <div className="flex items-center gap-2">
              {showProviderStatus &&
                data.providerStatus.slice(0, 3).map((ps) => (
                  <span
                    key={ps.provider}
                    className="hidden font-mono text-[10px] text-ink-subtle sm:inline"
                  >
                    {ps.provider}: {ps.status} ({ps.latencyMs}ms)
                  </span>
                ))}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs font-medium text-ink-subtle hover:text-ink"
              >
                Hide
              </button>
            </div>
          </div>

          {data.results.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="text-sm font-medium text-ink">
                No reliable medicine reference found
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Check spelling, try a generic composition name, or scan the packaging with MediScan.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border max-h-[420px] overflow-y-auto">
              {data.results.map((item) => (
                <div
                  key={item.reference.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-canvas/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (onSelect) {
                        onSelect(item);
                        setOpen(false);
                      }
                    }}
                    className="flex flex-1 items-start gap-3.5 text-left min-w-0"
                  >
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-md border border-border bg-stone">
                      {item.reference.imageUrl ? (
                        <img
                          src={item.reference.imageUrl}
                          alt={item.reference.brandName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-mono text-[9px] text-ink-subtle">
                          NO IMG
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">
                          {item.reference.brandName}
                        </span>
                        <span className="rounded bg-stone px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink">
                          {item.reference.strength}
                        </span>
                        <PrescriptionBadge cls={item.reference.prescriptionClass} />
                        {item.reference.isVerifiedReference ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-pine">
                            <CheckCircle2 className="h-3 w-3" /> Local IN Ref
                          </span>
                        ) : (
                          <Badge tone="cobalt">{item.reference.marketPriority} Source</Badge>
                        )}
                        {item.isAmbiguous && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber">
                            <AlertTriangle className="h-3 w-3" /> Confirm exact match
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {item.reference.saltComposition} · {item.reference.manufacturer}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-ink-subtle">
                        Match {item.matchScore}% — {item.matchReason}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pl-3">
                    {item.commercialProduct ? (
                      <div className="text-right mr-1">
                        <div className="font-mono text-sm font-semibold text-ink tabular-nums">
                          {formatINR(item.commercialProduct.sellingPricePaise)}
                        </div>
                        <div className="text-[10px] text-ink-subtle">
                          {item.inStock ? "In stock" : "Out of stock"}
                        </div>
                      </div>
                    ) : (
                      <Badge tone="neutral">Reference Only</Badge>
                    )}

                    {renderActions ? (
                      renderActions(item)
                    ) : (
                      <Link href={`/medicines/${item.commercialProduct?.id ?? item.reference.id}`}>
                        <Button size="sm" variant={onSelect ? "outline" : "primary"}>
                          View details
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-border bg-canvas px-4 py-2 text-[10.5px] leading-snug text-ink-subtle">
            {data.disclaimer}
          </div>
        </div>
      )}
    </div>
  );
}
