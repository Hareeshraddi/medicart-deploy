"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { Button, Input, Label, Panel } from "@/components/primitives/ui";
import { useAuth } from "@/components/shared/AppProviders";

const DEMO_QUICK_ACCOUNTS = [
  { role: "Customer", email: "customer@medicart.local", pass: "MediCustomer#2026" },
  { role: "Patient", email: "patient@medicart.local", pass: "MediPatient#2026" },
  { role: "Doctor", email: "doctor@medicart.local", pass: "MediDoctor#2026" },
  { role: "Pharmacist", email: "pharmacist@medicart.local", pass: "MediPharma#2026" },
  { role: "Admin", email: "admin@medicart.local", pass: "MediAdmin#2026" },
  { role: "Super Admin", email: "superadmin@medicart.local", pass: "MediSuper#2026" },
];

function SignInContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshAuth } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e?: React.FormEvent, overrideEmail?: string, overridePw?: string) => {
    e?.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: overrideEmail ?? email,
          password: overridePw ?? password,
          rememberMe,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Sign in failed");
        return;
      }
      await refreshAuth();
      const next = searchParams.get("next");
      router.push(next && next.startsWith("/") ? next : json.data.redirectTo);
      router.refresh();
    } catch {
      setError("Unable to reach authentication server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left editorial panel */}
      <div className="hidden flex-col justify-between border-r border-border bg-pine p-10 text-white lg:col-span-5 lg:flex">
        <Link href="/">
          <BrandLogo inverted subtitle="Six-Role Platform" />
        </Link>
        <div>
          <h1 className="font-serif text-4xl font-normal leading-tight text-white">
            One identity engine across commerce, care, and clinical operations.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-emerald-100/80">
            Protected with scrypt password hashing, SHA-256 hashed HTTP-only session cookies, sliding-window rate limiting, and atomic local JSON persistence.
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] text-emerald-100/70">
          <ShieldCheck className="h-4 w-4" /> Academic Demonstration · Zero External DB
        </div>
      </div>

      {/* Right form */}
      <div className="flex flex-col items-center justify-center bg-canvas px-4 py-12 lg:col-span-7">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Link href="/">
              <BrandLogo subtitle="Healthcare Platform" />
            </Link>
          </div>

          <h2 className="font-serif text-3xl text-ink">Sign in</h2>
          <p className="mt-1 text-xs text-ink-muted">
            New to MEDICART?{" "}
            <Link href="/sign-up" className="font-medium text-pine underline underline-offset-4">
              Create an account
            </Link>
          </p>

          <Panel className="mt-6 p-6">
            <form onSubmit={(e) => void submit(e)} className="space-y-4">
              <div>
                <Label htmlFor="signin-email">Email address</Label>
                <Input
                  id="signin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@medicart.local"
                  className="mt-1"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="signin-password">Password</Label>
                  <Link href="/forgot-password" className="text-[11px] text-pine hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative mt-1">
                  <Input
                    id="signin-password"
                    type={showPw ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink"
                    aria-label="Toggle password visibility"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-ink-muted">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                Remember me for 14 days
              </label>

              {error && (
                <div className="rounded-md border border-[#ecc4b5] bg-vermilion-soft px-3 py-2 text-xs text-vermilion">
                  {error}
                </div>
              )}

              <Button type="submit" disabled={loading} className="w-full">
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign in to workspace
              </Button>
            </form>
          </Panel>

          {/* Clearly labelled local academic demonstration quick sign-in */}
          <div className="mt-6 rounded-lg border border-border bg-surface p-4">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
              Synthetic Academic Demo Accounts (Local Testing Only)
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {DEMO_QUICK_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                    void submit(undefined, acc.email, acc.pass);
                  }}
                  className="rounded-md border border-border bg-canvas px-2.5 py-2 text-left transition-colors hover:border-pine hover:bg-pine-soft"
                >
                  <div className="text-xs font-semibold text-ink">{acc.role}</div>
                  <div className="truncate font-mono text-[9.5px] text-ink-subtle">
                    {acc.email.split("@")[0]}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <SignInContent />
    </Suspense>
  );
}
