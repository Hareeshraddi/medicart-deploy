"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { Button, Input, Label, Panel } from "@/components/primitives/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (json.ok) {
      setMessage(json.data.message);
      setToken(json.data.demoResetToken ?? null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-block"><BrandLogo /></Link>
        <Panel className="p-6">
          <h1 className="font-serif text-2xl text-ink">Forgot password</h1>
          <p className="mt-1 text-xs text-ink-muted">
            External email sending is not configured; local demo recovery issues a short-lived token directly.
          </p>
          <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
            <div>
              <Label htmlFor="fp-email">Account email</Label>
              <Input id="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
            </div>
            <Button type="submit" className="w-full">Generate Recovery Token</Button>
          </form>
          {message && (
            <div className="mt-4 rounded-md border border-pine-border bg-pine-soft p-3 text-xs text-pine">
              <p>{message}</p>
              {token && (
                <div className="mt-2 rounded bg-surface p-2 font-mono text-[11px] break-all text-ink">
                  Token: {token}
                </div>
              )}
              <Link
                href={`/reset-password?email=${encodeURIComponent(email)}${token ? `&token=${encodeURIComponent(token)}` : ""}`}
                className="mt-2 inline-block font-semibold underline"
              >
                Continue to Reset Password →
              </Link>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
