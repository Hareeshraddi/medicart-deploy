"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, Search, Sparkles, X } from "lucide-react";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { Button } from "@/components/primitives/ui";
import { useAuth } from "./AppProviders";
import { ROLE_META } from "@/lib/constants";

export function PublicHeader() {
  const { user, openCommandPalette, openAssistant, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { href: "/medicines", label: "Medicines" },
    { href: "/intelligence", label: "Intelligence" },
    { href: "/mediscan", label: "MediScan" },
    { href: "/doctors", label: "Doctors" },
    { href: "/prescriptions/upload", label: "Upload Rx" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-canvas/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link href="/" className="shrink-0">
            <BrandLogo subtitle="Healthcare Platform" />
          </Link>
          <nav className="hidden items-center gap-6 md:flex" aria-label="Primary">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <button
            type="button"
            onClick={openCommandPalette}
            className="inline-flex h-8.5 items-center gap-2 rounded-md border border-border bg-surface px-3 text-xs text-ink-subtle transition-colors hover:border-border-strong hover:text-ink"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Quick search</span>
            <kbd className="rounded bg-stone px-1.5 py-0.5 font-mono text-[10px]">Ctrl K</kbd>
          </button>
          <button
            type="button"
            onClick={openAssistant}
            className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-border bg-surface text-pine hover:bg-pine-soft"
            title="MEDICART Assistant"
            aria-label="Open Assistant"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </button>
          {user ? (
            <div className="flex items-center gap-2">
              <Link href={ROLE_META[user.primaryRole].homeRoute}>
                <Button size="sm" variant="primary">
                  Open {ROLE_META[user.primaryRole].label}
                </Button>
              </Link>
              <Button size="sm" variant="ghost" onClick={() => void signOut()}>
                Sign out
              </Button>
            </div>
          ) : (
            <>
              <Link href="/sign-in">
                <Button size="sm" variant="ghost">
                  Sign in
                </Button>
              </Link>
              <Link href="/sign-up">
                <Button size="sm" variant="primary">
                  Get started
                </Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="rounded-md p-2 text-ink md:hidden"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-surface px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMobileOpen(false)}
                className="text-sm font-medium text-ink"
              >
                {l.label}
              </Link>
            ))}
            <div className="mt-2 flex gap-2 border-t border-border pt-3">
              {user ? (
                <Link href={ROLE_META[user.primaryRole].homeRoute} className="flex-1">
                  <Button size="sm" className="w-full">
                    Open Workspace
                  </Button>
                </Link>
              ) : (
                <>
                  <Link href="/sign-in" className="flex-1">
                    <Button size="sm" variant="outline" className="w-full">
                      Sign in
                    </Button>
                  </Link>
                  <Link href="/sign-up" className="flex-1">
                    <Button size="sm" className="w-full">
                      Sign up
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
