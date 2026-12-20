"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  Loader2,
  ScanLine,
  ShieldAlert,
  Upload,
} from "lucide-react";
import type { IntelligenceResponse } from "@/types/domain";
import { Badge, Button, Input, Label, Panel, PrescriptionBadge, Textarea } from "@/components/primitives/ui";
import { formatINR } from "@/lib/utils";

interface ScanResult {
  blocked: boolean;
  reason?: string;
  parsed?: {
    extractedName: string | null;
    strength: string | null;
    batchNumber: string | null;
    expiryDate: string | null;
    barcode: string | null;
    manufacturerHint: string | null;
    warnings: string[];
  };
  intelligence?: IntelligenceResponse | null;
  authenticityDisclaimer?: string;
}

export function MediScanStudio({
  onMedicineConfirmed,
}: {
  onMedicineConfirmed?: (refId: string, name: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [barcode, setBarcode] = useState("");
  const [packagingText, setPackagingText] = useState("");
  const [loosePillFlag, setLoosePillFlag] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is not supported in this browser. Upload an image instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setError("Camera permission denied or unavailable. Use drag-and-drop upload or manual barcode entry.");
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setPreviewUrl(canvas.toDataURL("image/jpeg", 0.85));
    setFileName("camera-capture.jpg");
    stopCamera();
    void tryBarcodeDetect(canvas);
  };

  const tryBarcodeDetect = async (source: HTMLCanvasElement | HTMLImageElement) => {
    try {
      const w = window as unknown as {
        BarcodeDetector?: new () => { detect: (el: unknown) => Promise<Array<{ rawValue: string }>> };
      };
      if (w.BarcodeDetector) {
        const detector = new w.BarcodeDetector();
        const codes = await detector.detect(source);
        if (codes[0]?.rawValue) {
          setBarcode(codes[0].rawValue);
        }
      }
    } catch {
      // Browser doesn't support native BarcodeDetector — manual entry remains available
    }
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      setPreviewUrl(url);
      const img = new Image();
      img.onload = () => void tryBarcodeDetect(img);
      img.src = url;
    };
    reader.readAsDataURL(file);
  };

  const runScan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setScanning(true);
    setError(null);
    try {
      const res = await fetch("/api/intelligence/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barcode: barcode.trim() || undefined,
          packagingText: packagingText.trim() || undefined,
          fileName: fileName || undefined,
          isLoosePillQuery: loosePillFlag,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Scan failed");
      } else {
        setResult(json.data);
      }
    } catch {
      setError("Failed to contact MediScan service.");
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Capture / Upload / Packaging Input */}
      <Panel className="p-6 lg:col-span-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ScanLine className="h-4 w-4 text-pine" />
            <h2 className="text-sm font-semibold text-ink">Capture Packaging or Barcode</h2>
          </div>
          <Badge tone="pine">All Roles</Badge>
        </div>

        {/* Visual viewport / Upload dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className="relative mb-4 flex min-h-[220px] flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed border-border-strong bg-canvas"
        >
          {cameraActive ? (
            <div className="relative h-full w-full">
              <video ref={videoRef} className="h-56 w-full object-cover" muted playsInline />
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
                <Button type="button" size="sm" onClick={captureFrame}>
                  Capture Strip
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={stopCamera}>
                  Stop
                </Button>
              </div>
            </div>
          ) : previewUrl ? (
            <div className="relative w-full p-2">
              <img
                src={previewUrl}
                alt="Scanned packaging preview"
                className="mx-auto max-h-56 rounded object-contain"
              />
              <div className="mt-2 flex items-center justify-between px-1 text-[11px] text-ink-muted">
                <span className="truncate font-mono">{fileName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewUrl(null);
                    setFileName("");
                  }}
                  className="font-medium text-vermilion hover:underline"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center">
              <Upload className="mx-auto mb-2.5 h-6 w-6 text-ink-subtle" />
              <p className="text-xs font-medium text-ink">
                Drop a box, strip, or bottle label image
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">
                JPG, PNG, or WebP · Kept strictly on your device preview
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 text-xs font-medium text-ink hover:bg-stone">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />
                </label>
                <Button type="button" size="sm" variant="outline" onClick={() => void startCamera()}>
                  <Camera className="h-3.5 w-3.5" />
                  Use Camera
                </Button>
              </div>
            </div>
          )}
        </div>

        <form onSubmit={(e) => void runScan(e)} className="space-y-4">
          <div>
            <Label htmlFor="scan-barcode">Barcode / EAN-13 (optional)</Label>
            <div className="relative mt-1">
              <Barcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
              <Input
                id="scan-barcode"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="e.g. 8906000010015 (Dolo 650)"
                className="pl-9 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="scan-text">Printed packaging / OCR text</Label>
            <Textarea
              id="scan-text"
              rows={3}
              value={packagingText}
              onChange={(e) => setPackagingText(e.target.value)}
              placeholder={"Paste or enter printed label lines, e.g.\nDolo 650\nMicro Labs Ltd\nB.No: ML-2604A  Exp: 04/2028"}
              className="mt-1 font-mono text-xs"
            />
          </div>

          <label className="flex items-start gap-2 rounded-md border border-border bg-canvas px-3 py-2 text-[11px] text-ink-muted">
            <input
              type="checkbox"
              checked={loosePillFlag}
              onChange={(e) => setLoosePillFlag(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Test safety rule: this is an unmarked loose pill without original packaging
            </span>
          </label>

          {error && (
            <div className="rounded-md border border-[#ecc4b5] bg-vermilion-soft px-3 py-2 text-xs text-vermilion">
              {error}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={scanning} className="flex-1">
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
              Analyze Packaging
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setBarcode("8906000010015");
                setPackagingText("Dolo 650 Tablet\nParacetamol 650 mg\nMicro Labs Ltd\nB.No: ML-2604A Exp: 04/2028");
                setLoosePillFlag(false);
              }}
            >
              Load Sample
            </Button>
          </div>
        </form>
      </Panel>

      {/* Right: Extracted Structured Fields & Confirmed Intelligence Matches */}
      <div className="space-y-4 lg:col-span-7">
        {!result ? (
          <Panel className="flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-pine-soft text-pine">
              <ScanLine className="h-5 w-5" />
            </div>
            <h3 className="font-serif text-xl text-ink">Ready to inspect packaging</h3>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted">
              Scan a barcode, upload a blister strip photo, or load the sample label to inspect extracted batch, expiry, strength, and verified medicine references side by side.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2 text-[11px] text-ink-subtle">
              <span className="rounded border border-border bg-canvas px-2.5 py-1">Barcode: 8906000010015</span>
              <span className="rounded border border-border bg-canvas px-2.5 py-1">Barcode: 8906000010022</span>
              <span className="rounded border border-border bg-canvas px-2.5 py-1">Barcode: 8906000010053</span>
            </div>
          </Panel>
        ) : result.blocked ? (
          <Panel className="border-[#ecc4b5] bg-vermilion-soft p-6">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-vermilion" />
              <div>
                <h3 className="text-sm font-semibold text-vermilion">Loose Pill Identification Blocked</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink">{result.reason}</p>
              </div>
            </div>
          </Panel>
        ) : (
          <>
            <Panel className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Extracted Label Fields
                </h3>
                <Badge tone="amber">Confirm before use</Badge>
              </div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: "Detected Name", value: result.parsed?.extractedName },
                  { label: "Strength", value: result.parsed?.strength },
                  { label: "Manufacturer Hint", value: result.parsed?.manufacturerHint },
                  { label: "Barcode", value: result.parsed?.barcode, mono: true },
                  { label: "Batch No.", value: result.parsed?.batchNumber, mono: true },
                  { label: "Expiry", value: result.parsed?.expiryDate, mono: true },
                ].map((f) => (
                  <div key={f.label} className="rounded-md border border-border bg-canvas px-3 py-2">
                    <dt className="text-[10px] uppercase tracking-wide text-ink-subtle">{f.label}</dt>
                    <dd className={`mt-0.5 truncate text-xs font-medium text-ink ${f.mono ? "font-mono" : ""}`}>
                      {f.value || "Not readable"}
                    </dd>
                  </div>
                ))}
              </dl>
              {result.parsed?.warnings && result.parsed.warnings.length > 0 && (
                <div className="mt-3 space-y-1">
                  {result.parsed.warnings.map((w, i) => (
                    <p key={i} className="flex items-start gap-1.5 text-[11px] text-amber">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {w}
                    </p>
                  ))}
                </div>
              )}
            </Panel>

            <Panel className="p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Matched Medicine References ({result.intelligence?.results.length ?? 0})
              </h3>
              {(result.intelligence?.results ?? []).length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No match found. Try entering the brand or generic name printed in larger letters.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {(result.intelligence?.results ?? []).map((item) => (
                    <div key={item.reference.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-14 w-16 shrink-0 overflow-hidden rounded border border-border bg-stone">
                          {item.reference.imageUrl && (
                            <img
                              src={item.reference.imageUrl}
                              alt={item.reference.brandName}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-ink">{item.reference.brandName}</span>
                            <PrescriptionBadge cls={item.reference.prescriptionClass} />
                            <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-pine">
                              <CheckCircle2 className="h-3 w-3" /> {item.matchScore}%
                            </span>
                          </div>
                          <p className="truncate text-xs text-ink-muted">
                            {item.reference.saltComposition} · {item.reference.manufacturer}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.commercialProduct && (
                          <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                            {formatINR(item.commercialProduct.sellingPricePaise)}
                          </span>
                        )}
                        {onMedicineConfirmed ? (
                          <Button
                            size="sm"
                            onClick={() => onMedicineConfirmed(item.reference.id, item.reference.brandName)}
                          >
                            Confirm Match
                          </Button>
                        ) : (
                          <Link href={`/medicines/${item.commercialProduct?.id ?? item.reference.id}`}>
                            <Button size="sm">Inspect</Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}
