import React from "react";
import { redirect } from "next/navigation";
import { getAuthContext, hasRole } from "@/server/security/session";
import { ROLE_META } from "@/lib/constants";
import { PatientExperience } from "@/experiences/patient/PatientExperience";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/sign-in?next=/patient");
  if (!hasRole(ctx.user, ["patient"])) {
    redirect(ROLE_META[ctx.user.primaryRole].homeRoute);
  }
  return <PatientExperience />;
}
