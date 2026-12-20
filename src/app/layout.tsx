import type { Metadata } from "next";
import "@/styles/globals.css";
import { AppProviders } from "@/components/shared/AppProviders";

export const metadata: Metadata = {
  title: "MEDICART — Intelligent Healthcare Commerce & Clinical Management",
  description:
    "Unified six-role healthcare commerce, clinical workspace, pharmacy verification, medicine intelligence, and MediScan platform built with local persistent JSON storage.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-canvas text-ink antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
