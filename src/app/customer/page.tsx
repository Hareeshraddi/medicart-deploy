import React from "react";
import { redirect } from "next/navigation";
import { getAuthContext, hasRole } from "@/server/security/session";
import { ROLE_META } from "@/lib/constants";
import { CustomerExperience } from "@/experiences/customer/CustomerExperience";

export const dynamic = "force-dynamic";

export default async function CustomerPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/sign-in?next=/customer");
  if (!hasRole(ctx.user, ["customer", "patient"])) {
    redirect(ROLE_META[ctx.user.primaryRole].homeRoute);
  }
  return <CustomerExperience />;
}
