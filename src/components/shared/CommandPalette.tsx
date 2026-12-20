"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Activity,
  ArrowRight,
  Building2,
  ClipboardCheck,
  FileSearch,
  Home,
  Pill,
  ScanLine,
  Search,
  Shield,
  ShoppingBag,
  Stethoscope,
  X,
} from "lucide-react";
import type { IntelligenceSearchResult, PublicUser } from "@/types/domain";
import { ROLE_META } from "@/lib/constants";
import { formatINR } from "@/lib/utils";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: PublicUser | null;
}

export function CommandPalette({ open, onOpenChange, user }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<IntelligenceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults([]);
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/intelligence/search?q=${encodeURIComponent(trimmed)}&external=false&limit=5`,
          { signal: controller.signal }
        );
        const json = await res.json();
        if (json.ok) setResults(json.data.results ?? []);
      } catch {
        // Aborted
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const links = [
    { label: "Homepage", href: "/", icon: Home, show: true },
    { label: "Medicine Intelligence Explorer", href: "/intelligence", icon: FileSearch, show: true },
    { label: "MediScan Packaging & Barcode Scanner", href: "/mediscan", icon: ScanLine, show: true },
    { label: "MEDICART Store (Customer)", href: "/customer", icon: ShoppingBag, show: !user || user.roles.includes("customer") || user.roles.includes("patient") },
    { label: "Doctor Directory", href: "/doctors", icon: Stethoscope, show: true },
    { label: "MEDICART Care (Patient)", href: "/patient", icon: Activity, show: Boolean(user?.roles.includes("patient")) },
    { label: "MEDICART Clinical (Doctor)", href: "/doctor", icon: Stethoscope, show: Boolean(user?.roles.includes("doctor")) },
    { label: "MEDICART Pharmacy (Pharmacist)", href: "/pharmacist", icon: ClipboardCheck, show: Boolean(user?.roles.includes("pharmacist")) },
    { label: "MEDICART Operations (Admin)", href: "/admin", icon: Building2, show: Boolean(user?.roles.includes("admin")) },
    { label: "MEDICART Control (Super Admin)", href: "/super-admin", icon: Shield, show: Boolean(user?.roles.includes("super_admin")) },
  ].filter((l) => l.show);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/35 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-[12%] z-50 w-[92vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border-strong bg-surface shadow-2xl">
          <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
          <div className="flex items-center gap-3 border-b border-border px-4 py-3">
            <Search className="h-4 w-4 text-ink-subtle" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search medicines (e.g. Dolo 650) or jump to a workspace…"
              className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
            />
            <span className="hidden rounded border border-border bg-stone px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle sm:inline">
              ESC
            </span>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded p-1 text-ink-subtle hover:bg-stone hover:text-ink"
              aria-label="Close command palette"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto p-2">
            {query.trim().length >= 2 && (
              <div className="mb-2">
                <div className="px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                  {searching ? "Detecting medicines…" : "Medicine Intelligence Matches"}
                </div>
                {results.length === 0 && !searching && (
                  <div className="px-2.5 py-3 text-xs text-ink-muted">
                    No instant local match.{" "}
                    <button
                      type="button"
                      onClick={() => go(`/intelligence?q=${encodeURIComponent(query)}`)}
                      className="font-medium text-pine underline"
                    >
                      Search external providers →
                    </button>
                  </div>
                )}
                {results.map((item) => (
                  <button
                    key={item.reference.id}
                    type="button"
                    onClick={() =>
                      go(`/medicines/${item.commercialProduct?.id ?? item.reference.id}`)
                    }
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors hover:bg-stone"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-canvas">
                        <Pill className="h-4 w-4 text-pine" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-ink">
                          {item.reference.brandName}
                        </div>
                        <div className="truncate text-xs text-ink-muted">
                          {item.reference.saltComposition} · {item.reference.manufacturer}
                        </div>
                      </div>
                    </div>
                    <div className="ml-3 flex shrink-0 items-center gap-2">
                      {item.commercialProduct ? (
                        <span className="font-mono text-xs font-medium text-pine tabular-nums">
                          {formatINR(item.commercialProduct.sellingPricePaise)}
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-ink-subtle">REF ONLY</span>
                      )}
                      <ArrowRight className="h-3.5 w-3.5 text-ink-subtle" />
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div>
              <div className="px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                {user ? `Navigation · ${ROLE_META[user.primaryRole].label}` : "Quick Navigation"}
              </div>
              {links.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => go(item.href)}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-stone"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-ink-muted" />
                      {item.label}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-ink-subtle" />
                  </button>
                );
              })}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
