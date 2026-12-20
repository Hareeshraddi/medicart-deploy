import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { ACADEMIC_DISCLAIMER } from "@/lib/constants";

export function PublicFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-1">
            <BrandLogo subtitle="Local-First Edition" />
            <p className="mt-3 text-xs leading-relaxed text-ink-muted">
              Six purpose-built healthcare experiences united by one medicine intelligence engine and atomic local JSON persistence.
            </p>
          </div>
          <div>
            <h4 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-subtle">
              Platform
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-ink-muted">
              <li><Link href="/medicines" className="hover:text-ink">Medicines Catalogue</Link></li>
              <li><Link href="/intelligence" className="hover:text-ink">Medicine Intelligence</Link></li>
              <li><Link href="/mediscan" className="hover:text-ink">MediScan Scanner</Link></li>
              <li><Link href="/doctors" className="hover:text-ink">Doctor Directory</Link></li>
              <li><Link href="/prescriptions/upload" className="hover:text-ink">Upload Prescription</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-subtle">
              Experiences
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-ink-muted">
              <li><Link href="/customer" className="hover:text-ink">MEDICART Store (Customer)</Link></li>
              <li><Link href="/patient" className="hover:text-ink">MEDICART Care (Patient)</Link></li>
              <li><Link href="/doctor" className="hover:text-ink">MEDICART Clinical (Doctor)</Link></li>
              <li><Link href="/pharmacist" className="hover:text-ink">MEDICART Pharmacy (Pharmacist)</Link></li>
              <li><Link href="/admin" className="hover:text-ink">MEDICART Operations (Admin)</Link></li>
              <li><Link href="/super-admin" className="hover:text-ink">MEDICART Control (Super Admin)</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-subtle">
              Documentation
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-ink-muted">
              <li><Link href="/about" className="hover:text-ink">About MEDICART</Link></li>
              <li><Link href="/help" className="hover:text-ink">Help Centre</Link></li>
              <li><Link href="/contact" className="hover:text-ink">Contact</Link></li>
              <li><Link href="/privacy" className="hover:text-ink">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-ink">Terms of Use</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-10 border-t border-border pt-6 text-[11px] leading-relaxed text-ink-subtle">
          <p>{ACADEMIC_DISCLAIMER}</p>
        </div>
      </div>
    </footer>
  );
}
