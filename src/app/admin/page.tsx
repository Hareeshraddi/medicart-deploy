import React from "react";
import { redirect } from "next/navigation";
import { getAuthContext, hasRole } from "@/server/security/session";
import { ROLE_META } from "@/lib/constants";
import { AdminExperience } from "@/experiences/admin/AdminExperience";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/sign-in?next=/admin");
  if (!hasRole(ctx.user, ["admin"])) {
    redirect(ROLE_META[ctx.user.primaryRole].homeRoute);
  }
  return <AdminExperience />;
}
