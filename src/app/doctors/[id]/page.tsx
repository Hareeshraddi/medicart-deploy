"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, Clock } from "lucide-react";
import type { DoctorProfile } from "@/types/domain";
import { formatINR, getTodayIST } from "@/lib/utils";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { Badge, Button, Input, Label, Panel, Textarea } from "@/components/primitives/ui";
import { useAuth } from "@/components/shared/AppProviders";

export default function DoctorBookingPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [doctor, setDoctor] = useState<DoctorProfile | null>(null);
  const [date, setDate] = useState(getTodayIST());
  const [slots, setSlots] = useState<Array<{ startTime: string; endTime: string; available: boolean }>>([]);
  const [selectedTime, setSelectedTime] = useState("");
  const [type, setType] = useState<"in_person" | "demo_online">("in_person");
  const [reason, setReason] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadSlots = async (targetDate: string) => {
    const res = await fetch(`/api/doctors/${params.id}?date=${encodeURIComponent(targetDate)}`);
    const json = await res.json();
    if (json.ok) {
      setDoctor(json.data.doctor);
      setSlots(json.data.slots ?? []);
      setSelectedTime("");
    }
  };

  useEffect(() => {
    void loadSlots(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id, date]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push(`/sign-in?next=/doctors/${params.id}`);
      return;
    }
    if (!selectedTime) {
      setStatusMsg({ ok: false, text: "Select an available time slot first." });
      return;
    }
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doctorProfileId: params.id,
          date,
          startTime: selectedTime,
          consultationType: type,
          reason,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        setStatusMsg({
          ok: true,
          text: `Confirmed ${json.data.appointmentCode} for ${date} at ${selectedTime} IST.`,
        });
        setReason("");
        await loadSlots(date);
      } else {
        setStatusMsg({ ok: false, text: json.error?.message ?? "Booking failed" });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/doctors" className="mb-5 inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to directory
        </Link>

        {!doctor ? (
          <Panel className="p-10 text-center text-sm text-ink-muted">Loading clinician profile…</Panel>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <Panel className="p-6 lg:col-span-5">
              <Badge tone="pine">Approved Synthetic Profile</Badge>
              <h1 className="mt-3 font-serif text-3xl text-ink">{doctor.fullName}</h1>
              <p className="mt-1 text-sm font-medium text-pine">{doctor.specialization}</p>
              <p className="mt-2 text-xs text-ink-muted">{doctor.qualification}</p>
              <p className="mt-1 text-xs text-ink-subtle">
                {doctor.hospitalOrClinic} · {doctor.city}
              </p>
              <p className="mt-1 font-mono text-[11px] text-ink-subtle">
                Reg: {doctor.registrationNumber} · {doctor.medicalCouncil}
              </p>
              <p className="mt-4 text-xs leading-relaxed text-ink-muted">{doctor.biography}</p>
              <div className="mt-5 border-t border-border pt-4 flex items-center justify-between">
                <span className="text-xs text-ink-muted">Consultation fee (Demo)</span>
                <span className="font-mono text-lg font-semibold text-ink">
                  {formatINR(doctor.consultationFeePaise, false)}
                </span>
              </div>
            </Panel>

            <Panel className="p-6 lg:col-span-7">
              <h2 className="text-sm font-semibold text-ink">Book Appointment (Asia/Kolkata)</h2>
              <form onSubmit={(e) => void handleBook(e)} className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="appt-date">Date</Label>
                    <div className="relative mt-1">
                      <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
                      <Input
                        id="appt-date"
                        type="date"
                        value={date}
                        min={getTodayIST()}
                        onChange={(e) => setDate(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Consultation Mode</Label>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setType("in_person")}
                        className={`h-9.5 rounded-md border text-xs font-medium ${
                          type === "in_person" ? "border-pine bg-pine-soft text-pine" : "border-border bg-surface text-ink-muted"
                        }`}
                      >
                        In-Person
                      </button>
                      <button
                        type="button"
                        onClick={() => setType("demo_online")}
                        className={`h-9.5 rounded-md border text-xs font-medium ${
                          type === "demo_online" ? "border-pine bg-pine-soft text-pine" : "border-border bg-surface text-ink-muted"
                        }`}
                      >
                        Online (Demo)
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <Label className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" /> Available Slots
                  </Label>
                  {slots.length === 0 ? (
                    <p className="mt-2 rounded-md border border-border bg-canvas px-3 py-3 text-xs text-ink-muted">
                      No clinic slots scheduled on this date. Try another weekday.
                    </p>
                  ) : (
                    <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {slots.map((s) => (
                        <button
                          key={s.startTime}
                          type="button"
                          disabled={!s.available}
                          onClick={() => setSelectedTime(s.startTime)}
                          className={`rounded-md border px-2 py-2 font-mono text-xs transition-colors ${
                            !s.available
                              ? "cursor-not-allowed border-border bg-stone text-ink-subtle line-through"
                              : selectedTime === s.startTime
                                ? "border-pine bg-pine text-white"
                                : "border-border bg-surface text-ink hover:border-pine"
                          }`}
                        >
                          {s.startTime}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <Label htmlFor="appt-reason">Brief reason for visit</Label>
                  <Textarea
                    id="appt-reason"
                    rows={3}
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Seasonal allergy review and intermittent mild fever"
                    className="mt-1"
                  />
                </div>

                {statusMsg && (
                  <div
                    className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
                      statusMsg.ok
                        ? "border-pine-border bg-pine-soft text-pine"
                        : "border-[#ecc4b5] bg-vermilion-soft text-vermilion"
                    }`}
                  >
                    {statusMsg.ok && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                    <span>{statusMsg.text}</span>
                  </div>
                )}

                <Button type="submit" disabled={submitting} className="w-full">
                  {user ? (submitting ? "Booking…" : "Confirm Appointment Slot") : "Sign In to Book Appointment"}
                </Button>
              </form>
            </Panel>
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
