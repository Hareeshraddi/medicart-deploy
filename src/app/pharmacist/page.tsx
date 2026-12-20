import React from "react";
import { redirect } from "next/navigation";
import { getAuthContext, hasRole } from "@/server/security/session";
import { ROLE_META } from "@/lib/constants";
import { PharmacistExperience } from "@/experiences/pharmacist/PharmacistExperience";

export const dynamic = "force-dynamic";

export default async function PharmacistPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/sign-in?next=/pharmacist");
  if (!hasRole(ctx.user, ["pharmacist"])) {
    redirect(ROLE_META[ctx.user.primaryRole].homeRoute);
  }
  return <PharmacistExperience />;
}
