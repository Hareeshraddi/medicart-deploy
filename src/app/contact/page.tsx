import React from "react";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";
import { Panel } from "@/components/primitives/ui";

export default function ContactPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="font-serif text-4xl text-ink">Contact</h1>
        <Panel className="mt-6 p-6 text-xs leading-relaxed text-ink-muted space-y-2">
          <p><strong className="text-ink">Academic Support:</strong> MEDICART Local Demonstration Instance</p>
          <p><strong className="text-ink">Runtime:</strong> http://localhost:3000</p>
          <p>Signed-in Customers and Patients can open support tickets and medicine availability requests directly inside their workspace, routed to Administrators.</p>
        </Panel>
      </main>
      <PublicFooter />
    </div>
  );
}
