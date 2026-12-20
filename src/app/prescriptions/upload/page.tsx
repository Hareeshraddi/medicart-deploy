"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileText, Lock, Upload } from "lucide-react";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { Badge, Button, Input, Label, Panel } from "@/components/primitives/ui";
import { useAuth } from "@/components/shared/AppProviders";

export default function UploadPrescriptionPage() {
  const { user } = useAuth();
  const [doctorName, setDoctorName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; code?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setResult({ ok: false, text: "Select a PDF, JPG, PNG, or WebP prescription file." });
      return;
    }
    setUploading(true);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("folder", "prescriptions");
      const upRes = await fetch("/api/documents/upload", { method: "POST", body: form });
      const upJson = await upRes.json();
      if (!upJson.ok) {
        setResult({ ok: false, text: upJson.error?.message ?? "File upload failed" });
        return;
      }
      const rxRes = await fetch("/api/prescriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "uploaded",
          doctorName: doctorName.trim() || "External Clinician",
          documentStoragePath: upJson.data.storagePath,
          originalFileName: upJson.data.originalFileName,
          mimeType: upJson.data.mimeType,
        }),
      });
      const rxJson = await rxRes.json();
      if (rxJson.ok) {
        setResult({
          ok: true,
          code: rxJson.data.prescriptionCode,
          text: `Prescription stored privately in storage/private/ and queued for pharmacist review.`,
        });
        setFile(null);
        setDoctorName("");
      } else {
        setResult({ ok: false, text: rxJson.error?.message ?? "Failed to record prescription" });
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 sm:px-6">
        <Badge tone="pine">
          <Lock className="h-3 w-3" /> Stored Outside Public Directory
        </Badge>
        <h1 className="mt-3 font-serif text-4xl text-ink">Upload Prescription</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Uploaded documents use generated UUID filenames, remain strictly private on disk, and are queued for manual review by an approved pharmacist.
        </p>

        <Panel className="mt-6 p-6">
          {!user ? (
            <div className="py-6 text-center">
              <FileText className="mx-auto mb-3 h-7 w-7 text-ink-subtle" />
              <p className="text-sm font-medium text-ink">Sign in required to attach private prescriptions</p>
              <p className="mt-1 text-xs text-ink-muted">Ownership checks prevent unauthorized access to uploaded medical files.</p>
              <Link href="/sign-in?next=/prescriptions/upload" className="mt-4 inline-block">
                <Button>Sign In</Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div>
                <Label htmlFor="doc-name">Prescribing Doctor Name (optional)</Label>
                <Input
                  id="doc-name"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  placeholder="e.g. Dr. Ramesh Iyer"
                  className="mt-1"
                />
              </div>

              <div>
                <Label>Prescription File (PDF, JPG, PNG, WebP · max 8 MB)</Label>
                <label className="mt-1 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border-strong bg-canvas px-4 py-8 text-center hover:border-pine">
                  <Upload className="mb-2 h-5 w-5 text-ink-subtle" />
                  <span className="text-xs font-medium text-ink">
                    {file ? file.name : "Click to select prescription file"}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              {result && (
                <div
                  className={`flex items-start gap-2 rounded-md border px-3 py-2.5 text-xs ${
                    result.ok
                      ? "border-pine-border bg-pine-soft text-pine"
                      : "border-[#ecc4b5] bg-vermilion-soft text-vermilion"
                  }`}
                >
                  {result.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
                  <span>
                    {result.code && <strong className="font-mono mr-1">{result.code}:</strong>}
                    {result.text}
                  </span>
                </div>
              )}

              <Button type="submit" disabled={uploading} className="w-full">
                {uploading ? "Uploading privately…" : "Submit Prescription for Pharmacist Review"}
              </Button>
            </form>
          )}
        </Panel>
      </main>
      <PublicFooter />
    </div>
  );
}
