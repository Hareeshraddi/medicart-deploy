"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Download,
  FileText,
  HeartPulse,
  LogOut,
  Pill,
  Plus,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Upload,
} from "lucide-react";
import type { Appointment, Order, PatientProfile, Prescription } from "@/types/domain";
import { formatDateIST } from "@/lib/utils";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { Badge, Button, EmptyState, Input, Label, Panel } from "@/components/primitives/ui";
import { MedicineIntelligenceBar } from "@/components/intelligence/MedicineIntelligenceBar";
import { NotificationsPopover } from "@/components/shared/NotificationsPopover";
import { useAuth } from "@/components/shared/AppProviders";

export function PatientExperience() {
  const { user, signOut, openAssistant } = useAuth();
  const [section, setSection] = useState<"timeline" | "prescriptions" | "cabinet" | "allergies" | "consent">("timeline");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Allergy & Medication forms
  const [allergySub, setAllergySub] = useState("");
  const [allergyReaction, setAllergyReaction] = useState("");
  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("");
  const [medFreq, setMedFreq] = useState("");

  const load = useCallback(async () => {
    const [aRes, rxRes, oRes, pfRes] = await Promise.all([
      fetch("/api/appointments"),
      fetch("/api/prescriptions"),
      fetch("/api/orders"),
      fetch("/api/patient/profile"),
    ]);
    const [aJ, rxJ, oJ, pfJ] = await Promise.all([aRes.json(), rxRes.json(), oRes.json(), pfRes.json()]);
    if (aJ.ok) setAppointments(aJ.data ?? []);
    if (rxJ.ok) setPrescriptions(rxJ.data ?? []);
    if (oJ.ok) setOrders(oJ.data ?? []);
    if (pfJ.ok) setProfile(pfJ.data ?? null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const flash = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(null), 3000);
  };

  const addAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !allergySub.trim()) return;
    const next = [
      ...profile.allergies,
      {
        substance: allergySub.trim(),
        severity: "moderate" as const,
        reaction: allergyReaction.trim() || "Self-reported",
        recordedAt: new Date().toISOString().slice(0, 10),
      },
    ];
    const res = await fetch("/api/patient/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allergies: next }),
    });
    const json = await res.json();
    if (json.ok) {
      setProfile(json.data);
      setAllergySub("");
      setAllergyReaction("");
      flash("Allergy record updated.");
    }
  };

  const addMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !medName.trim()) return;
    const next = [
      ...profile.currentMedications,
      {
        medicineName: medName.trim(),
        dosage: medDosage.trim() || "As advised on label",
        frequency: medFreq.trim() || "Patient-configured reminder",
        reminderTimes: ["09:00"],
        active: true,
        source: "patient" as const,
      },
    ];
    const res = await fetch("/api/patient/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentMedications: next }),
    });
    const json = await res.json();
    if (json.ok) {
      setProfile(json.data);
      setMedName("");
      setMedDosage("");
      setMedFreq("");
      flash("Added to personal medicine cabinet.");
    }
  };

  const updateConsent = async (patch: Partial<PatientProfile["consentSettings"]>) => {
    if (!profile) return;
    const next = {
      shareRecordsWithAssignedDoctors: profile.consentSettings.shareRecordsWithAssignedDoctors,
      shareWithPharmacyForFulfilment: profile.consentSettings.shareWithPharmacyForFulfilment,
      allowExternalAiExtraction: profile.consentSettings.allowExternalAiExtraction,
      ...patch,
    };
    const res = await fetch("/api/patient/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consentSettings: next }),
    });
    const json = await res.json();
    if (json.ok) {
      setProfile(json.data);
      flash("Privacy consent preferences saved.");
    }
  };

  // Build chronological healthcare journey timeline
  const timelineEvents = [
    ...appointments.map((a) => ({
      id: `a-${a.id}`,
      date: a.date,
      kind: "appointment" as const,
      title: `Consultation with ${a.doctorName}`,
      subtitle: `${a.specialization} · ${a.startTime} IST · ${a.status}`,
      detail: a.reason,
    })),
    ...prescriptions.map((rx) => ({
      id: `rx-${rx.id}`,
      date: rx.issuedDate,
      kind: "prescription" as const,
      title: `Prescription ${rx.prescriptionCode}`,
      subtitle: `${rx.doctorName} · ${rx.medicines.length} medicine(s) · ${rx.status.replace(/_/g, " ")}`,
      detail: rx.generalAdvice || "Tap Prescriptions to download PDF.",
    })),
    ...orders.map((o) => ({
      id: `o-${o.id}`,
      date: o.createdAt.slice(0, 10),
      kind: "order" as const,
      title: `Medicine Order ${o.orderNumber}`,
      subtitle: `${o.items.length} item(s) · ${o.status.replace(/_/g, " ")}`,
      detail: o.prescriptionRequired ? "Prescription linked" : "OTC Wellness Order",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="min-h-screen bg-[#F7F6F2]">
      {/* Calm Personal Companion Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/"><BrandLogo subtitle="Care" /></Link>
          <div className="flex items-center gap-2">
            <Link href="/doctors"><Button size="sm" variant="outline"><Calendar className="h-3.5 w-3.5" /> Book Visit</Button></Link>
            <Link href="/customer" className="hidden sm:inline-flex"><Button size="sm" variant="ghost"><ShoppingBag className="h-3.5 w-3.5" /> Store</Button></Link>
            <button type="button" onClick={openAssistant} className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-border bg-surface text-pine" aria-label="Assistant">
              <Sparkles className="h-3.5 w-3.5" />
            </button>
            <NotificationsPopover />
            <Button size="icon" variant="ghost" onClick={() => void signOut()} aria-label="Sign out"><LogOut className="h-4 w-4" /></Button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12">
        {/* Lightweight Contextual Spine (NOT a dense enterprise sidebar!) */}
        <aside className="space-y-5 lg:col-span-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-pine">Personal Health Journal</p>
            <h1 className="mt-1 font-serif text-3xl leading-tight text-ink">
              {user?.fullName ?? "Patient"}
            </h1>
            {profile?.bloodGroup && (
              <p className="mt-1 text-xs text-ink-muted">Blood group: <strong className="font-mono text-ink">{profile.bloodGroup}</strong></p>
            )}
          </div>

          <nav className="flex flex-wrap gap-1.5 lg:flex-col">
            {[
              { id: "timeline" as const, label: "Health Timeline", icon: HeartPulse },
              { id: "prescriptions" as const, label: `Prescriptions (${prescriptions.length})`, icon: FileText },
              { id: "cabinet" as const, label: "Medicine Cabinet", icon: Pill },
              { id: "allergies" as const, label: "Allergies & Contacts", icon: ShieldCheck },
              { id: "consent" as const, label: "Privacy & Consent", icon: ShieldCheck },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                    section === item.id ? "bg-pine text-white" : "text-ink-muted hover:bg-surface hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <Panel className="p-4 space-y-2.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Quick Actions</p>
            <Link href="/mediscan" className="block">
              <Button size="sm" variant="outline" className="w-full justify-start"><ScanLine className="h-3.5 w-3.5" /> Scan Medicine Pack</Button>
            </Link>
            <Link href="/prescriptions/upload" className="block">
              <Button size="sm" variant="outline" className="w-full justify-start"><Upload className="h-3.5 w-3.5" /> Upload Prescription</Button>
            </Link>
          </Panel>
        </aside>

        {/* Central Care Feed */}
        <main className="space-y-6 lg:col-span-9">
          {message && (
            <div className="rounded-lg border border-pine-border bg-pine-soft px-4 py-2.5 text-xs font-medium text-pine">
              {message}
            </div>
          )}

          <Panel className="p-4">
            <MedicineIntelligenceBar
              compact
              placeholder="Detect any medicine you are taking or prescribed…"
              renderActions={(item) => (
                <Button
                  size="sm"
                  variant="subtle"
                  onClick={() => {
                    setMedName(item.reference.canonicalName);
                    setSection("cabinet");
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add to Cabinet
                </Button>
              )}
            />
          </Panel>

          {section === "timeline" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl text-ink">Your Healthcare Journey</h2>
                <Link href="/doctors"><Button size="sm">New Appointment</Button></Link>
              </div>
              {timelineEvents.length === 0 ? (
                <EmptyState
                  icon={<Calendar className="h-5 w-5" />}
                  title="Your timeline starts here"
                  description="Book a consultation, upload a prescription, or order medicines to see events chronologically."
                />
              ) : (
                <div className="relative space-y-4 border-l-2 border-pine-border pl-6">
                  {timelineEvents.map((ev) => (
                    <div key={ev.id} className="relative">
                      <span className="absolute -left-[31px] top-4 h-3 w-3 rounded-full border-2 border-surface bg-pine" />
                      <Panel className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge tone={ev.kind === "prescription" ? "pine" : ev.kind === "appointment" ? "cobalt" : "neutral"}>
                            {ev.kind}
                          </Badge>
                          <span className="font-mono text-[11px] text-ink-subtle">{formatDateIST(ev.date)}</span>
                        </div>
                        <h3 className="mt-2 text-sm font-semibold text-ink">{ev.title}</h3>
                        <p className="text-xs font-medium text-pine">{ev.subtitle}</p>
                        <p className="mt-1 text-xs text-ink-muted">{ev.detail}</p>
                      </Panel>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "prescriptions" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl text-ink">Digital Prescription Wallet</h2>
                <Link href="/prescriptions/upload"><Button size="sm" variant="outline"><Upload className="h-3.5 w-3.5" /> Upload External Rx</Button></Link>
              </div>
              {prescriptions.map((rx) => (
                <Panel key={rx.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-ink">{rx.prescriptionCode}</span>
                        <Badge tone={rx.status === "approved" || rx.status === "dispensed" ? "pine" : rx.status === "rejected" ? "vermilion" : "amber"}>
                          {rx.status.replace(/_/g, " ")}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">{rx.doctorName} · Issued {rx.issuedDate}</p>
                    </div>
                    <a href={`/api/prescriptions/${rx.id}/pdf`} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> Download PDF</Button>
                    </a>
                  </div>
                  {rx.medicines.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {rx.medicines.map((m, i) => (
                        <div key={i} className="rounded-md bg-canvas px-3 py-2 text-xs">
                          <span className="font-semibold text-ink">{m.medicineName}</span> · {m.dosage} · {m.frequency} · {m.duration}
                          {m.instructions && <p className="mt-0.5 text-ink-muted">{m.instructions}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-3 font-mono text-[10px] text-ink-subtle">Verification Hash: {rx.verificationHash}</p>
                </Panel>
              ))}
            </div>
          )}

          {section === "cabinet" && (
            <div className="grid gap-6 md:grid-cols-12">
              <div className="space-y-3 md:col-span-7">
                <h2 className="font-serif text-2xl text-ink">Personal Medicine Cabinet</h2>
                {(profile?.currentMedications ?? []).map((m, idx) => (
                  <Panel key={idx} className="p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-ink">{m.medicineName}</span>
                      <Badge tone={m.source === "clinician" ? "pine" : "neutral"}>{m.source}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">{m.dosage} · {m.frequency}</p>
                    {m.notes && <p className="mt-1 text-[11px] text-ink-subtle">{m.notes}</p>}
                  </Panel>
                ))}
              </div>
              <Panel className="p-5 md:col-span-5">
                <h3 className="text-sm font-semibold text-ink">Add Medication Reminder</h3>
                <p className="mt-1 text-[11px] text-ink-muted">Enter clinician- or self-recorded instructions. MEDICART never computes dosage.</p>
                <form onSubmit={(e) => void addMedication(e)} className="mt-3 space-y-3">
                  <div><Label>Medicine Name</Label><Input required value={medName} onChange={(e) => setMedName(e.target.value)} className="mt-1" /></div>
                  <div><Label>Dosage</Label><Input value={medDosage} onChange={(e) => setMedDosage(e.target.value)} placeholder="e.g. 1 tablet" className="mt-1" /></div>
                  <div><Label>Frequency</Label><Input value={medFreq} onChange={(e) => setMedFreq(e.target.value)} placeholder="e.g. Once daily after breakfast" className="mt-1" /></div>
                  <Button type="submit" className="w-full">Save to Cabinet</Button>
                </form>
              </Panel>
            </div>
          )}

          {section === "allergies" && (
            <div className="grid gap-6 md:grid-cols-12">
              <div className="space-y-4 md:col-span-7">
                <h2 className="font-serif text-2xl text-ink">Allergies &amp; Emergency Contacts</h2>
                {(profile?.allergies ?? []).map((al, i) => (
                  <Panel key={i} className="p-4 border-[#ecc4b5] bg-vermilion-soft/40">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-vermilion">{al.substance}</span>
                      <Badge tone="vermilion">{al.severity}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">{al.reaction}</p>
                  </Panel>
                ))}
                {(profile?.emergencyContacts ?? []).map((ec, i) => (
                  <Panel key={i} className="p-4">
                    <div className="text-sm font-semibold text-ink">{ec.name} ({ec.relationship})</div>
                    <div className="font-mono text-xs text-ink-muted">{ec.phone}</div>
                  </Panel>
                ))}
              </div>
              <Panel className="p-5 md:col-span-5">
                <h3 className="text-sm font-semibold text-ink">Record Allergy</h3>
                <form onSubmit={(e) => void addAllergy(e)} className="mt-3 space-y-3">
                  <div><Label>Substance / Medicine</Label><Input required value={allergySub} onChange={(e) => setAllergySub(e.target.value)} className="mt-1" /></div>
                  <div><Label>Reaction</Label><Input value={allergyReaction} onChange={(e) => setAllergyReaction(e.target.value)} className="mt-1" /></div>
                  <Button type="submit" className="w-full">Add Allergy Note</Button>
                </form>
              </Panel>
            </div>
          )}

          {section === "consent" && profile && (
            <Panel className="p-6 space-y-4">
              <h2 className="font-serif text-2xl text-ink">Consent Management</h2>
              {[
                {
                  key: "shareRecordsWithAssignedDoctors" as const,
                  title: "Share records with assigned doctors",
                  desc: "Allows clinicians you book with to view your consultation history.",
                },
                {
                  key: "shareWithPharmacyForFulfilment" as const,
                  title: "Share prescription with pharmacy for fulfilment",
                  desc: "Permits approved pharmacists to verify attached prescriptions.",
                },
                {
                  key: "allowExternalAiExtraction" as const,
                  title: "Allow external AI document extraction",
                  desc: "Opt-in only. Off by default to protect sensitive documents.",
                },
              ].map((item) => (
                <label key={item.key} className="flex items-start justify-between gap-4 border-b border-border pb-4 last:border-0">
                  <div>
                    <div className="text-sm font-medium text-ink">{item.title}</div>
                    <div className="text-xs text-ink-muted">{item.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile.consentSettings[item.key]}
                    onChange={(e) => void updateConsent({ [item.key]: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-pine"
                  />
                </label>
              ))}
            </Panel>
          )}
        </main>
      </div>
    </div>
  );
}
