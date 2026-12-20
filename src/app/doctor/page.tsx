import React from "react";
import { redirect } from "next/navigation";
import { getAuthContext, hasRole } from "@/server/security/session";
import { ROLE_META } from "@/lib/constants";
import { DoctorExperience } from "@/experiences/doctor/DoctorExperience";

export const dynamic = "force-dynamic";

export default async function DoctorPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/sign-in?next=/doctor");
  if (!hasRole(ctx.user, ["doctor"])) {
    redirect(ROLE_META[ctx.user.primaryRole].homeRoute);
  }
  return <DoctorExperience />;
}
