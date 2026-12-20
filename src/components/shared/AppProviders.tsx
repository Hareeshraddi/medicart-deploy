"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { DoctorProfile, PatientProfile, PharmacistProfile, PublicUser } from "@/types/domain";
import { CommandPalette } from "./CommandPalette";
import { AssistantDrawer } from "./AssistantDrawer";

interface AuthContextValue {
  user: PublicUser | null;
  doctorProfile: DoctorProfile | null;
  pharmacistProfile: PharmacistProfile | null;
  patientProfile: PatientProfile | null;
  unreadNotifications: number;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
  openCommandPalette: () => void;
  openAssistant: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AppProviders");
  }
  return ctx;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [doctorProfile, setDoctorProfile] = useState<DoctorProfile | null>(null);
  const [pharmacistProfile, setPharmacistProfile] = useState<PharmacistProfile | null>(null);
  const [patientProfile, setPatientProfile] = useState<PatientProfile | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const json = await res.json();
      if (json.ok && json.data?.authenticated) {
        setUser(json.data.user);
        setDoctorProfile(json.data.doctorProfile ?? null);
        setPharmacistProfile(json.data.pharmacistProfile ?? null);
        setPatientProfile(json.data.patientProfile ?? null);
        setUnreadNotifications(json.data.unreadNotifications ?? 0);
      } else {
        setUser(null);
        setDoctorProfile(null);
        setPharmacistProfile(null);
        setPatientProfile(null);
        setUnreadNotifications(0);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/sign-out", { method: "POST" });
    await refreshAuth();
    window.location.href = "/";
  }, [refreshAuth]);

  return (
    <AuthContext.Provider
      value={{
        user,
        doctorProfile,
        pharmacistProfile,
        patientProfile,
        unreadNotifications,
        loading,
        refreshAuth,
        signOut,
        openCommandPalette: () => setPaletteOpen(true),
        openAssistant: () => setAssistantOpen(true),
      }}
    >
      {children}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} user={user} />
      <AssistantDrawer open={assistantOpen} onOpenChange={setAssistantOpen} user={user} />
    </AuthContext.Provider>
  );
}
