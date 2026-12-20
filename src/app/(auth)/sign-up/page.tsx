"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { Button, Input, Label, Panel, Textarea } from "@/components/primitives/ui";
import { INDIAN_MEDICAL_COUNCILS, INDIAN_PHARMACY_COUNCILS } from "@/lib/constants";
import { calculatePasswordStrength } from "@/lib/utils";
import { useAuth } from "@/components/shared/AppProviders";

type PublicRole = "customer" | "patient" | "doctor" | "pharmacist";

export default function SignUpPage() {
  const router = useRouter();
  const { refreshAuth } = useAuth();
  const [role, setRole] = useState<PublicRole>("customer");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [dual, setDual] = useState(true);

  // Professional onboarding fields
  const [qualification, setQualification] = useState("");
  const [specialization, setSpecialization] = useState("General Medicine");
  const [experienceYears, setExperienceYears] = useState("3");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [medicalCouncil, setMedicalCouncil] = useState<string>(INDIAN_MEDICAL_COUNCILS[0]);
  const [pharmacyCouncil, setPharmacyCouncil] = useState<string>(INDIAN_PHARMACY_COUNCILS[0]);
  const [hospitalOrClinic, setHospitalOrClinic] = useState("");
  const [consultationFeeRupees, setConsultationFeeRupees] = useState("500");
  const [biography, setBiography] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = calculatePasswordStrength(password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payload = {
        fullName,
        email,
        mobile,
        password,
        role,
        dualCustomerPatient: role === "customer" || role === "patient" ? dual : false,
        ...(role === "doctor"
          ? {
              qualification,
              specialization,
              experienceYears: Number(experienceYears),
              registrationNumber,
              medicalCouncil,
              hospitalOrClinic,
              consultationFeeRupees: Number(consultationFeeRupees),
              biography,
            }
          : {}),
        ...(role === "pharmacist"
          ? {
              qualification,
              experienceYears: Number(experienceYears),
              registrationNumber,
              registrationCouncil: pharmacyCouncil,
            }
          : {}),
      };

      const res = await fetch("/api/auth/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Registration failed");
        return;
      }
      await refreshAuth();
      router.push(json.data.redirectTo);
      router.refresh();
    } catch {
      setError("Network error during registration.");
    } finally {
      setLoading(false);
    }
  };

  const roles: Array<{ id: PublicRole; label: string; desc: string }> = [
    { id: "customer", label: "Customer", desc: "Shop & compare" },
    { id: "patient", label: "Patient", desc: "Care & records" },
    { id: "doctor", label: "Doctor", desc: "Clinical Rx (Approval)" },
    { id: "pharmacist", label: "Pharmacist", desc: "Verify Rx (Approval)" },
  ];

  return (
    <div className="min-h-screen bg-canvas px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <Link href="/">
            <BrandLogo subtitle="Create Account" />
          </Link>
          <Link href="/sign-in" className="text-xs font-medium text-pine hover:underline">
            Already registered? Sign in
          </Link>
        </div>

        <h1 className="font-serif text-3xl text-ink">Create your MEDICART account</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Administrator and Super Administrator accounts are never publicly registrable.
        </p>

        <Panel className="mt-6 p-6">
          <form onSubmit={(e) => void submit(e)} className="space-y-5">
            {/* Role selection */}
            <div>
              <Label>Account Role</Label>
              <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {roles.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRole(r.id)}
                    className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                      role === r.id
                        ? "border-pine bg-pine-soft text-pine"
                        : "border-border bg-surface text-ink hover:border-border-strong"
                    }`}
                  >
                    <div className="text-xs font-semibold">{r.label}</div>
                    <div className="mt-0.5 text-[10px] text-ink-muted">{r.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="su-name">Full name</Label>
                <Input id="su-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="su-mobile">Mobile number</Label>
                <Input id="su-mobile" required value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="+91 98450 00000" className="mt-1" />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="su-email">Email address</Label>
                <Input id="su-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="su-password">Password</Label>
                <div className="relative mt-1">
                  <Input
                    id="su-password"
                    type={showPw ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars, upper, lower, number"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {password && (
                  <div className="mt-2 flex items-center gap-2 text-[11px]">
                    <div className="flex flex-1 gap-1">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <span
                          key={i}
                          className={`h-1 flex-1 rounded-full ${
                            i <= strength.score
                              ? strength.score >= 4
                                ? "bg-pine"
                                : "bg-amber"
                              : "bg-stone-deep"
                          }`}
                        />
                      ))}
                    </div>
                    <span className="font-mono text-ink-muted">{strength.label}</span>
                  </div>
                )}
              </div>
            </div>

            {(role === "customer" || role === "patient") && (
              <label className="flex items-center gap-2 rounded-md border border-border bg-canvas px-3 py-2.5 text-xs text-ink-muted">
                <input type="checkbox" checked={dual} onChange={(e) => setDual(e.target.checked)} />
                Enable both Customer storefront &amp; Patient care capabilities on this account
              </label>
            )}

            {(role === "doctor" || role === "pharmacist") && (
              <div className="space-y-4 rounded-lg border border-border bg-canvas p-4">
                <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-amber">
                  Professional Onboarding — Requires Administrator Approval (Synthetic Credentials)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Qualification</Label>
                    <Input
                      required
                      value={qualification}
                      onChange={(e) => setQualification(e.target.value)}
                      placeholder={role === "doctor" ? "MBBS, MD" : "B.Pharm"}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Registration Number (Demo Format)</Label>
                    <Input
                      required
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value)}
                      placeholder={role === "doctor" ? "KMC-SYN-12345" : "KSPC-SYN-12345"}
                      className="mt-1 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label>Experience (Years)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="60"
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Registration Council</Label>
                    <select
                      value={role === "doctor" ? medicalCouncil : pharmacyCouncil}
                      onChange={(e) =>
                        role === "doctor"
                          ? setMedicalCouncil(e.target.value)
                          : setPharmacyCouncil(e.target.value)
                      }
                      className="mt-1 h-9.5 w-full rounded-md border border-border bg-surface px-3 text-xs text-ink"
                    >
                      {(role === "doctor" ? INDIAN_MEDICAL_COUNCILS : INDIAN_PHARMACY_COUNCILS).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  {role === "doctor" && (
                    <>
                      <div>
                        <Label>Specialization</Label>
                        <Input
                          value={specialization}
                          onChange={(e) => setSpecialization(e.target.value)}
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label>Consultation Fee (INR)</Label>
                        <Input
                          type="number"
                          value={consultationFeeRupees}
                          onChange={(e) => setConsultationFeeRupees(e.target.value)}
                          className="mt-1"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Label>Hospital or Clinic</Label>
                        <Input
                          value={hospitalOrClinic}
                          onChange={(e) => setHospitalOrClinic(e.target.value)}
                          className="mt-1"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Label>Professional Biography</Label>
                        <Textarea
                          rows={2}
                          value={biography}
                          onChange={(e) => setBiography(e.target.value)}
                          className="mt-1"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-md border border-[#ecc4b5] bg-vermilion-soft px-3 py-2 text-xs text-vermilion">
                {error}
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Account
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
