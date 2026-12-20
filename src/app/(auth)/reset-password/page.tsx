"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { Button, Input, Label, Panel } from "@/components/primitives/ui";

function ResetPasswordContent() {
  const sp = useSearchParams();
  const [email, setEmail] = useState(sp.get("email") ?? "");
  const [token, setToken] = useState(sp.get("token") ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, token, newPassword }),
    });
    const json = await res.json();
    setStatus({
      ok: json.ok,
      text: json.ok ? json.data.message : json.error?.message ?? "Reset failed",
    });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-block"><BrandLogo /></Link>
        <Panel className="p-6">
          <h1 className="font-serif text-2xl text-ink">Reset password</h1>
          <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
            <div>
              <Label>Email</Label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Recovery token</Label>
              <Input required value={token} onChange={(e) => setToken(e.target.value)} className="mt-1 font-mono text-xs" />
            </div>
            <div>
              <Label>New password</Label>
              <Input type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-1" />
            </div>
            <Button type="submit" className="w-full">Update Password</Button>
          </form>
          {status && (
            <div className={`mt-4 rounded-md border p-3 text-xs ${status.ok ? "border-pine-border bg-pine-soft text-pine" : "border-[#ecc4b5] bg-vermilion-soft text-vermilion"}`}>
              {status.text}
              {status.ok && (
                <Link href="/sign-in" className="ml-2 font-semibold underline">Sign in →</Link>
              )}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
