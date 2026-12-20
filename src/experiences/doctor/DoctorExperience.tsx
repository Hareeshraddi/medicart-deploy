"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Download,
  FilePlus2,
  LogOut,
  Plus,
  ScanLine,
  Sparkles,
  Stethoscope,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import type { Appointment, IntelligenceSearchResult, PrescribedMedicine, Prescription } from "@/types/domain";
import { BrandMark } from "@/components/primitives/BrandLogo";
import { Badge, Button, EmptyState, Input, Label, Panel, Textarea } from "@/components/primitives/ui";
import { MedicineIntelligenceBar } from "@/components/intelligence/MedicineIntelligenceBar";
import { NotificationsPopover } from "@/components/shared/NotificationsPopover";
import { useAuth } from "@/components/shared/AppProviders";

export function DoctorExperience() {
  const { user, doctorProfile, signOut, openAssistant } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [selectedApptId, setSelectedApptId] = useState<string>("");
  const [chiefComplaint, setChiefComplaint] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [bp, setBp] = useState("120/80");
  const [pulse, setPulse] = useState("74");
  const [temp, setTemp] = useState("36.8");
  const [spo2, setSpo2] = useState("98");
  const [followUpDate, setFollowUpDate] = useState("");
  const [advice, setAdvice] = useState("");
  const [rxMeds, setRxMeds] = useState<PrescribedMedicine[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [aRes, rxRes] = await Promise.all([
      fetch("/api/appointments"),
      fetch("/api/prescriptions"),
    ]);
    const [aJ, rxJ] = await Promise.all([aRes.json(), rxRes.json()]);
    if (aJ.ok) {
      const list = aJ.data ?? [];
      setAppointments(list);
      if (list[0] && !selectedApptId) {
        setSelectedApptId(list[0].id);
        setChiefComplaint(list[0].reason);
      }
    }
    if (rxJ.ok) setPrescriptions(rxJ.data ?? []);
  }, [selectedApptId]);

  useEffect(() => {
    void load();
  }, [load]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const selectedAppt = appointments.find((a) => a.id === selectedApptId) ?? null;

  const addMedicineFromIntel = (result: IntelligenceSearchResult) => {
    const r = result.reference;
    setRxMeds((prev) => [
      ...prev,
      {
        referenceId: r.id,
        medicineName: r.canonicalName,
        saltComposition: r.saltComposition,
        strength: r.strength,
        dosageForm: r.dosageForm,
        manufacturer: r.manufacturer,
        imageUrl: r.imageUrl,
        dosage: "1 unit",
        frequency: "Twice daily after food",
        duration: "5 days",
        instructions: "",
        quantity: 1,
      },
    ]);
    flash(`Added ${r.brandName} to prescription draft.`);
  };

  const updateMed = (index: number, patch: Partial<PrescribedMedicine>) => {
    setRxMeds((prev) => prev.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  };

  const issueConsultationAndRx = async () => {
    if (!selectedAppt) return;
    if (doctorProfile && doctorProfile.verificationStatus !== "approved") {
      flash("Administrator approval is required before issuing clinical records.");
      return;
    }
    setSaving(true);
    try {
      const cRes = await fetch("/api/consultations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: selectedAppt.id,
          chiefComplaint: chiefComplaint || selectedAppt.reason,
          clinicalNotes: clinicalNotes || "Clinician consultation completed.",
          vitals: {
            bloodPressure: bp,
            pulseBpm: Number(pulse),
            temperatureC: Number(temp),
            spo2Percent: Number(spo2),
          },
          followUpDate: followUpDate || null,
          status: "completed",
        }),
      });
      const cJson = await cRes.json();
      if (!cJson.ok) {
        flash(cJson.error?.message ?? "Failed to save consultation");
        return;
      }

      if (rxMeds.length > 0) {
        const rxRes = await fetch("/api/prescriptions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: "digital",
            appointmentId: selectedAppt.id,
            consultationId: cJson.data.id,
            patientId: selectedAppt.patientId,
            medicines: rxMeds,
            generalAdvice: advice,
            followUpDate: followUpDate || null,
          }),
        });
        const rxJson = await rxRes.json();
        if (!rxJson.ok) {
          flash(rxJson.error?.message ?? "Prescription issue failed");
          return;
        }
        flash(`Issued ${rxJson.data.prescriptionCode} and notified patient & pharmacist.`);
        setRxMeds([]);
        setClinicalNotes("");
        setAdvice("");
      } else {
        flash("Consultation notes saved.");
      }
      await load();
    } finally {
      setSaving(false);
    }
  };

  const approved = !doctorProfile || doctorProfile.verificationStatus === "approved";

  return (
    <div className="flex min-h-screen bg-[#F5F5F2]">
      {/* 56px Focused Clinical Icon Navigation Rail */}
      <aside className="hidden w-14 shrink-0 flex-col items-center justify-between bg-pine py-4 text-white md:flex">
        <div className="flex flex-col items-center gap-4">
          <Link href="/" title="MEDICART Home"><BrandMark inverted className="h-7 w-7" /></Link>
          <div className="my-1 h-px w-7 bg-white/15" />
          <button type="button" className="flex h-9 w-9 items-center justify-center rounded-md bg-white/15 text-white" title="Consultation Workspace">
            <Stethoscope className="h-4 w-4" />
          </button>
          <Link href="/mediscan" className="flex h-9 w-9 items-center justify-center rounded-md text-white/75 hover:bg-white/10 hover:text-white" title="MediScan">
            <ScanLine className="h-4 w-4" />
          </Link>
          <button type="button" onClick={openAssistant} className="flex h-9 w-9 items-center justify-center rounded-md text-white/75 hover:bg-white/10 hover:text-white" title="Assistant">
            <Sparkles className="h-4 w-4" />
          </button>
        </div>
        <button type="button" onClick={() => void signOut()} className="flex h-9 w-9 items-center justify-center rounded-md text-white/75 hover:bg-white/10 hover:text-white" title="Sign out">
          <LogOut className="h-4 w-4" />
        </button>
      </aside>

      {/* Main Multi-Panel Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-border bg-surface px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-pine">MEDICART CLINICAL</span>
            <span className="hidden text-xs text-ink-subtle sm:inline">|</span>
            <span className="hidden truncate text-xs text-ink-muted sm:inline">{user?.fullName}</span>
            {!approved && <Badge tone="amber">Approval Pending ({doctorProfile?.verificationStatus})</Badge>}
          </div>
          <div className="flex items-center gap-2">
            <NotificationsPopover />
            <Button size="sm" variant="ghost" className="md:hidden" onClick={() => void signOut()}>Sign out</Button>
          </div>
        </header>

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg bg-pine px-4 py-2.5 text-xs font-medium text-white shadow-lg">
            <CheckCircle2 className="h-4 w-4" /> {toast}
          </div>
        )}

        {!approved && (
          <div className="border-b border-[#ebd7a7] bg-amber-soft px-6 py-2.5 text-xs text-amber flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Your clinician account is <strong>{doctorProfile?.verificationStatus}</strong>. Administrator approval is required before issuing digital prescriptions.</span>
          </div>
        )}

        <div className="grid flex-1 gap-0 lg:grid-cols-12">
          {/* Left Panel: Daily Patient & Appointment Queue */}
          <section className="border-b border-border bg-surface p-4 lg:col-span-3 lg:border-b-0 lg:border-r">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                Patient Queue ({appointments.length})
              </h2>
              <Calendar className="h-3.5 w-3.5 text-ink-subtle" />
            </div>
            <div className="space-y-2">
              {appointments.length === 0 ? (
                <p className="rounded-md bg-canvas p-3 text-xs text-ink-muted">No appointments scheduled.</p>
              ) : (
                appointments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setSelectedApptId(a.id);
                      setChiefComplaint(a.reason);
                    }}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      selectedApptId === a.id
                        ? "border-pine bg-pine-soft/60"
                        : "border-border bg-canvas hover:border-border-strong"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-ink">{a.patientName}</span>
                      <span className="font-mono text-[10px] text-pine">{a.startTime}</span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-ink-muted">{a.reason}</p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="font-mono text-[9.5px] text-ink-subtle">{a.date}</span>
                      <Badge tone={a.status === "completed" ? "pine" : "cobalt"}>{a.status}</Badge>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          {/* Center Panel: Focused Consultation & Digital Prescription Editor */}
          <section className="space-y-5 p-4 lg:col-span-6 lg:p-6">
            {!selectedAppt ? (
              <EmptyState icon={<Stethoscope className="h-5 w-5" />} title="Select a patient from queue" description="Choose an appointment on the left to begin consultation notes and digital prescribing." />
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-pine">{selectedAppt.appointmentCode} · {selectedAppt.date} {selectedAppt.startTime} IST</p>
                    <h1 className="font-serif text-3xl text-ink">{selectedAppt.patientName}</h1>
                  </div>
                  <Badge tone="neutral">{selectedAppt.consultationType.replace("_", " ")}</Badge>
                </div>

                {/* Vitals strip */}
                <Panel className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
                  <div><Label>BP (mmHg)</Label><Input value={bp} onChange={(e) => setBp(e.target.value)} className="mt-1 h-8 font-mono text-xs" /></div>
                  <div><Label>Pulse (bpm)</Label><Input value={pulse} onChange={(e) => setPulse(e.target.value)} className="mt-1 h-8 font-mono text-xs" /></div>
                  <div><Label>Temp (°C)</Label><Input value={temp} onChange={(e) => setTemp(e.target.value)} className="mt-1 h-8 font-mono text-xs" /></div>
                  <div><Label>SpO₂ (%)</Label><Input value={spo2} onChange={(e) => setSpo2(e.target.value)} className="mt-1 h-8 font-mono text-xs" /></div>
                </Panel>

                <Panel className="space-y-3 p-4">
                  <div>
                    <Label>Chief Complaint</Label>
                    <Input value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} className="mt-1" />
                  </div>
                  <div>
                    <Label>Clinical Notes &amp; Observations</Label>
                    <Textarea rows={3} value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} placeholder="Enter clinician-observed findings (AI never diagnoses or prescribes independently)…" className="mt-1" />
                  </div>
                </Panel>

                {/* Live Auto-Detecting Digital Prescription Composer */}
                <Panel className="space-y-4 p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FilePlus2 className="h-4 w-4 text-pine" />
                      <h2 className="text-sm font-semibold text-ink">Digital Prescription Composer</h2>
                    </div>
                    <Badge tone="pine">Auto-Detect Live</Badge>
                  </div>

                  <MedicineIntelligenceBar
                    compact
                    placeholder="Start typing medicine name to auto-populate composition, strength & image…"
                    onSelect={addMedicineFromIntel}
                    renderActions={(item) => (
                      <Button size="sm" onClick={() => addMedicineFromIntel(item)}>
                        <Plus className="h-3.5 w-3.5" /> Add to Rx
                      </Button>
                    )}
                  />

                  {rxMeds.length > 0 && (
                    <div className="space-y-3">
                      {rxMeds.map((med, i) => (
                        <div key={i} className="rounded-lg border border-border bg-canvas p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-xs font-semibold text-ink">{med.medicineName}</span>
                              <span className="ml-2 font-mono text-[10px] text-ink-subtle">{med.strength}</span>
                              <p className="text-[11px] text-ink-muted">{med.saltComposition} · {med.manufacturer}</p>
                            </div>
                            <button type="button" onClick={() => setRxMeds((prev) => prev.filter((_, idx) => idx !== i))} className="text-ink-subtle hover:text-vermilion">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                            <Input value={med.dosage} onChange={(e) => updateMed(i, { dosage: e.target.value })} placeholder="Dosage" className="h-8 text-xs" />
                            <Input value={med.frequency} onChange={(e) => updateMed(i, { frequency: e.target.value })} placeholder="Frequency" className="h-8 text-xs" />
                            <Input value={med.duration} onChange={(e) => updateMed(i, { duration: e.target.value })} placeholder="Duration" className="h-8 text-xs" />
                          </div>
                          <Input value={med.instructions} onChange={(e) => updateMed(i, { instructions: e.target.value })} placeholder="Special instructions (e.g. take after meals)" className="mt-2 h-8 text-xs" />
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label>General Advice</Label>
                      <Input value={advice} onChange={(e) => setAdvice(e.target.value)} placeholder="Rest, hydration, warning signs…" className="mt-1" />
                    </div>
                    <div>
                      <Label>Follow-up Date</Label>
                      <Input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className="mt-1" />
                    </div>
                  </div>

                  <Button onClick={() => void issueConsultationAndRx()} disabled={saving || !approved} className="w-full">
                    {saving ? "Saving & Issuing…" : rxMeds.length > 0 ? `Complete Visit & Issue Rx (${rxMeds.length} medicine${rxMeds.length === 1 ? "" : "s"})` : "Save Consultation Notes"}
                  </Button>
                </Panel>
              </>
            )}
          </section>

          {/* Right Contextual Panel: Issued Prescription History */}
          <aside className="border-t border-border bg-surface p-4 lg:col-span-3 lg:border-l lg:border-t-0">
            <h2 className="mb-3 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Issued Prescriptions ({prescriptions.length})
            </h2>
            <div className="space-y-2.5">
              {prescriptions.map((rx) => (
                <div key={rx.id} className="rounded-lg border border-border bg-canvas p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-ink">{rx.prescriptionCode}</span>
                    <Badge tone={rx.status === "approved" ? "pine" : "amber"}>{rx.status.replace(/_/g, " ")}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">{rx.patientName}</p>
                  <p className="text-[10.5px] text-ink-subtle">{rx.medicines.length} item(s) · {rx.issuedDate}</p>
                  <a href={`/api/prescriptions/${rx.id}/pdf`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-pine hover:underline">
                    <Download className="h-3 w-3" /> PDF Copy
                  </a>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
