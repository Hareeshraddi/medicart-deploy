import React from "react";
import { PublicHeader } from "@/components/shared/PublicHeader";
import { PublicFooter } from "@/components/shared/PublicFooter";

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto max-w-3xl flex-1 px-4 py-12 sm:px-6 space-y-4">
        <h1 className="font-serif text-4xl text-ink">Privacy Policy</h1>
        <p className="text-xs leading-relaxed text-ink-muted">
          All application data in this local academic installation stays on your machine inside `data/` and `storage/private/`. Passwords are hashed using scrypt, sessions use SHA-256 hashed HTTP-only cookies, and uploaded prescriptions are never stored in public web directories.
        </p>
        <p className="text-xs leading-relaxed text-ink-muted">
          Use synthetic demonstration data only. External medicine reference lookups only send generic or brand search strings — never patient names, prescriptions, or personal records.
        </p>
      </main>
      <PublicFooter />
    </div>
  );
}
