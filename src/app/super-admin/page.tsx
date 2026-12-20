import React from "react";
import { redirect } from "next/navigation";
import { getAuthContext, hasRole } from "@/server/security/session";
import { ROLE_META } from "@/lib/constants";
import { SuperAdminExperience } from "@/experiences/super-admin/SuperAdminExperience";

export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/sign-in?next=/super-admin");
  if (!hasRole(ctx.user, ["super_admin"])) {
    redirect(ROLE_META[ctx.user.primaryRole].homeRoute);
  }
  return <SuperAdminExperience />;
}
