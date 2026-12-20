"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Database,
  HardDrive,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { ApplicationSettings, AuditEvent, PublicUser } from "@/types/domain";
import { formatBytes, formatIST } from "@/lib/utils";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import { Badge, Button, Input, Label, Panel } from "@/components/primitives/ui";
import { NotificationsPopover } from "@/components/shared/NotificationsPopover";
import { useAuth } from "@/components/shared/AppProviders";

interface BackupEntry {
  backupId: string;
  createdAt: string;
  createdBy: string;
  fileCount: number;
  totalBytes: number;
  note?: string;
}

interface ControlOverview {
  system: {
    nodeVersion: string;
    platform: string;
    uptimeSeconds: number;
    persistenceMode: string;
    dataUsage: { bytes: number; files: number };
    storageUsage: { bytes: number; files: number };
    totalCollections: number;
    healthyCollections: number;
  };
  roleDistribution: Array<{ role: string; count: number }>;
  activeSessions: number;
  totalUsers: number;
  cacheCount: number;
  backupCount: number;
  auditCount: number;
  recentAudits: AuditEvent[];
  integrity: Array<{ collection: string; valid: boolean; recordCount: number; errors: string[] }>;
  settings: ApplicationSettings | null;
}

export function SuperAdminExperience() {
  const { signOut, openAssistant } = useAuth();
  const [tab, setTab] = useState<"overview" | "iam" | "audit" | "providers" | "storage" | "flags">("overview");
  const [overview, setOverview] = useState<ControlOverview | null>(null);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Create Admin state
  const [admName, setAdmName] = useState("");
  const [admEmail, setAdmEmail] = useState("");
  const [admMobile, setAdmMobile] = useState("+91 98450 11111");
  const [admPass, setAdmPass] = useState("");
  const [admDept, setAdmDept] = useState("Operations");

  // Gemini key input (never displayed back after saving)
  const [geminiKey, setGeminiKey] = useState("");

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    const [ovRes, uRes, bRes] = await Promise.all([
      fetch("/api/super-admin/overview"),
      fetch("/api/super-admin/users"),
      fetch("/api/super-admin/backups"),
    ]);
    const [ovJ, uJ, bJ] = await Promise.all([ovRes.json(), uRes.json(), bRes.json()]);
    if (ovJ.ok) setOverview(ovJ.data);
    if (uJ.ok) setUsers(uJ.data ?? []);
    if (bJ.ok) setBackups(bJ.data ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/super-admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: admName,
        email: admEmail,
        mobile: admMobile,
        password: admPass,
        department: admDept,
        employeeCode: `MC-OPS-${Date.now().toString().slice(-3)}`,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      flash(`Created Administrator ${admEmail}.`);
      setAdmName("");
      setAdmEmail("");
      setAdmPass("");
      await load();
    } else {
      flash(json.error?.message ?? "Failed to create admin");
    }
  };

  const userAction = async (userId: string, action: "suspend" | "activate" | "revoke_sessions") => {
    const res = await fetch("/api/super-admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action }),
    });
    const json = await res.json();
    if (json.ok) {
      flash(`Executed "${action}".`);
      await load();
    } else {
      flash(json.error?.message ?? "Action blocked");
    }
  };

  const createSnapshot = async () => {
    const res = await fetch("/api/super-admin/backups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", note: "Manual Control Plane Snapshot" }),
    });
    const json = await res.json();
    if (json.ok) {
      flash(`Backup ${json.data.backupId} created with SHA-256 checksums.`);
      await load();
    }
  };

  const restoreSnapshot = async (backupId: string) => {
    const res = await fetch("/api/super-admin/backups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "restore", backupId }),
    });
    const json = await res.json();
    if (json.ok) {
      flash(`Restored ${json.data.restoredFiles} files (checksums verified).`);
      await load();
    } else {
      flash(json.error?.message ?? "Restore failed");
    }
  };

  const toggleFlag = async (key: keyof ApplicationSettings["featureFlags"]) => {
    const s = overview?.settings;
    if (!s) return;
    const nextFlags = { ...s.featureFlags, [key]: !s.featureFlags[key] };
    const res = await fetch("/api/super-admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ featureFlags: nextFlags }),
    });
    if ((await res.json()).ok) {
      flash(`Updated flag: ${key}`);
      await load();
    }
  };

  const saveGeminiKey = async () => {
    if (!geminiKey.trim()) return;
    const res = await fetch("/api/super-admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        integrationUpdate: { id: "gemini", enabled: true, apiKey: geminiKey.trim() },
      }),
    });
    if ((await res.json()).ok) {
      flash("Gemini API key encrypted with AES-256-GCM and stored locally.");
      setGeminiKey("");
      await load();
    }
  };

  const toggleProvider = async (id: string, enabled: boolean) => {
    await fetch("/api/super-admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ integrationUpdate: { id, enabled } }),
    });
    flash(`Provider ${id} ${enabled ? "enabled" : "disabled"}.`);
    await load();
  };

  return (
    <div className="min-h-screen bg-[#F2F3F5]">
      {/* Precision Slate-Graphite Technical Control Plane Header */}
      <header className="bg-control text-white">
        <div className="mx-auto flex h-15 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/"><BrandLogo inverted subtitle="Control Plane" compact /></Link>
            <span className="hidden rounded border border-control-border bg-control-surface px-2 py-0.5 font-mono text-[10px] text-emerald-300 sm:inline">
              {overview?.system.healthyCollections ?? 0}/{overview?.system.totalCollections ?? 0} REPOS HEALTHY
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void load()} className="inline-flex h-8.5 items-center gap-1.5 rounded-md border border-control-border px-2.5 text-xs text-neutral-300 hover:bg-control-surface hover:text-white">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button type="button" onClick={openAssistant} className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-control-border text-emerald-300 hover:bg-control-surface" aria-label="Assistant">
              <Sparkles className="h-3.5 w-3.5" />
            </button>
            <NotificationsPopover inverted />
            <button type="button" onClick={() => void signOut()} className="inline-flex h-8.5 items-center gap-1 rounded-md border border-control-border px-2.5 text-xs text-neutral-300 hover:bg-control-surface hover:text-white">
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="border-t border-control-border">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
            {[
              { id: "overview" as const, label: "System Overview" },
              { id: "iam" as const, label: "IAM & Admins" },
              { id: "audit" as const, label: "Audit Stream" },
              { id: "providers" as const, label: "Intelligence & Providers" },
              { id: "storage" as const, label: "Storage & Backups" },
              { id: "flags" as const, label: "Config & Flags" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`whitespace-nowrap border-b-2 px-4 py-3 font-mono text-[11px] font-medium transition-colors ${
                  tab === t.id
                    ? "border-emerald-400 text-white"
                    : "border-transparent text-neutral-400 hover:text-neutral-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md border border-control-border bg-control px-4 py-2.5 font-mono text-xs text-emerald-300 shadow-xl">
          {toast}
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {tab === "overview" && overview && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "DATA DISK USAGE", val: formatBytes(overview.system.dataUsage.bytes), sub: `${overview.system.dataUsage.files} JSON files`, icon: Database },
                { label: "PRIVATE STORAGE", val: formatBytes(overview.system.storageUsage.bytes), sub: `${overview.system.storageUsage.files} files (non-public)`, icon: HardDrive },
                { label: "ACTIVE SESSIONS", val: String(overview.activeSessions), sub: `${overview.totalUsers} registered users`, icon: Shield },
                { label: "RUNTIME UPTIME", val: `${Math.floor(overview.system.uptimeSeconds / 60)}m ${overview.system.uptimeSeconds % 60}s`, sub: `${overview.system.nodeVersion} · ${overview.system.platform}`, icon: Activity },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <Panel key={m.label} className="p-4">
                    <div className="flex items-center justify-between text-ink-subtle">
                      <span className="font-mono text-[10px] tracking-wider">{m.label}</span>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">{m.val}</p>
                    <p className="mt-1 font-mono text-[10.5px] text-ink-muted">{m.sub}</p>
                  </Panel>
                );
              })}
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <Panel className="p-5 lg:col-span-5">
                <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">Role Distribution</h2>
                <div className="space-y-2">
                  {overview.roleDistribution.map((r) => (
                    <div key={r.role} className="flex items-center justify-between rounded bg-canvas px-3 py-2 font-mono text-xs">
                      <span className="text-ink">{r.role}</span>
                      <Badge tone="dark">{r.count}</Badge>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel className="p-5 lg:col-span-7">
                <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Repository Integrity Matrix ({overview.system.healthyCollections}/{overview.system.totalCollections})
                </h2>
                <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
                  {overview.integrity.map((col) => (
                    <div key={col.collection} className="rounded border border-border bg-canvas px-2.5 py-2 font-mono text-[10.5px]">
                      <div className="truncate font-semibold text-ink">{col.collection}</div>
                      <div className={col.valid ? "text-pine" : "text-vermilion"}>
                        {col.valid ? "OK" : "ERR"} · {col.recordCount} rec
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          </>
        )}

        {tab === "iam" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <Panel className="p-5 lg:col-span-4 space-y-3">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">Provision Administrator</h2>
              <p className="text-xs text-ink-muted">Only Super Administrators can create Administrator accounts.</p>
              <form onSubmit={(e) => void createAdmin(e)} className="space-y-3">
                <div><Label>Full Name</Label><Input required value={admName} onChange={(e) => setAdmName(e.target.value)} className="mt-1" /></div>
                <div><Label>Email</Label><Input type="email" required value={admEmail} onChange={(e) => setAdmEmail(e.target.value)} className="mt-1" /></div>
                <div><Label>Mobile</Label><Input required value={admMobile} onChange={(e) => setAdmMobile(e.target.value)} className="mt-1" /></div>
                <div><Label>Department</Label><Input value={admDept} onChange={(e) => setAdmDept(e.target.value)} className="mt-1" /></div>
                <div><Label>Temporary Password</Label><Input type="password" required value={admPass} onChange={(e) => setAdmPass(e.target.value)} className="mt-1" /></div>
                <Button type="submit" variant="dark" className="w-full"><Plus className="h-3.5 w-3.5" /> Create Administrator</Button>
              </form>
            </Panel>

            <Panel className="overflow-x-auto lg:col-span-8">
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead className="border-b border-border bg-canvas font-mono text-[10px] uppercase text-ink-subtle">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">{u.fullName}</div>
                        <div className="font-mono text-[10.5px] text-ink-subtle">{u.email}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">{u.primaryRole}</td>
                      <td className="px-4 py-3"><Badge tone={u.status === "active" ? "pine" : "vermilion"}>{u.status}</Badge></td>
                      <td className="px-4 py-3 space-x-1.5 whitespace-nowrap">
                        <Button size="sm" variant="outline" onClick={() => void userAction(u.id, "revoke_sessions")}>Revoke</Button>
                        {u.status === "active" ? (
                          <Button size="sm" variant="danger" onClick={() => void userAction(u.id, "suspend")}>Suspend</Button>
                        ) : (
                          <Button size="sm" onClick={() => void userAction(u.id, "activate")}>Activate</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </div>
        )}

        {tab === "audit" && overview && (
          <Panel className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left font-mono text-[11px]">
              <thead className="border-b border-border bg-control text-neutral-300">
                <tr>
                  <th className="px-4 py-2.5">Timestamp (IST)</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Resource</th>
                  <th className="px-4 py-2.5">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {overview.recentAudits.map((ev) => (
                  <tr key={ev.id}>
                    <td className="px-4 py-2.5 text-ink-subtle whitespace-nowrap">{formatIST(ev.createdAt)}</td>
                    <td className="px-4 py-2.5 text-ink">{ev.actorName ?? ev.actorRole}</td>
                    <td className="px-4 py-2.5 font-semibold text-pine">{ev.action}</td>
                    <td className="px-4 py-2.5 text-ink-muted">{ev.resourceType}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={ev.outcome === "success" ? "pine" : "vermilion"}>{ev.outcome}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}

        {tab === "providers" && overview?.settings && (
          <div className="space-y-4">
            <Panel className="p-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-lg">
                  <h2 className="text-sm font-semibold text-ink">Optional Google Gemini API Integration</h2>
                  <p className="mt-1 text-xs text-ink-muted">Keys are encrypted locally using AES-256-GCM and never returned to the browser. Core medicine search works free without any key.</p>
                </div>
                <div className="flex gap-2">
                  <Input type="password" value={geminiKey} onChange={(e) => setGeminiKey(e.target.value)} placeholder="Paste Gemini API key…" className="w-60 font-mono text-xs" />
                  <Button variant="dark" onClick={() => void saveGeminiKey()}>Encrypt &amp; Save</Button>
                </div>
              </div>
            </Panel>
            <div className="grid gap-3 md:grid-cols-2">
              {overview.settings.integrations.map((intg) => (
                <Panel key={intg.id} className="flex items-center justify-between p-4">
                  <div>
                    <div className="text-sm font-semibold text-ink">{intg.name}</div>
                    <div className="font-mono text-[10.5px] text-ink-subtle">
                      Priority {intg.priority} · {intg.category} · Secret: {intg.hasSecret ? "encrypted" : "none"}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={intg.enabled ? "subtle" : "outline"}
                    onClick={() => void toggleProvider(intg.id, !intg.enabled)}
                  >
                    {intg.enabled ? "Enabled" : "Disabled"}
                  </Button>
                </Panel>
              ))}
            </div>
          </div>
        )}

        {tab === "storage" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Checksummed Local Snapshots ({backups.length})
              </h2>
              <Button variant="dark" size="sm" onClick={() => void createSnapshot()}>Create Backup Snapshot</Button>
            </div>
            {backups.length === 0 ? (
              <Panel className="p-8 text-center text-xs text-ink-muted">No backup snapshots yet. Click Create Backup Snapshot to generate a SHA-256 manifest backup in storage/backups/.</Panel>
            ) : (
              backups.map((b) => (
                <Panel key={b.backupId} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="font-mono text-xs font-semibold text-ink">{b.backupId}</div>
                    <div className="text-[11px] text-ink-muted">{formatIST(b.createdAt)} · {b.fileCount} files · {formatBytes(b.totalBytes)}</div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void restoreSnapshot(b.backupId)}>Verify &amp; Restore</Button>
                </Panel>
              ))
            )}
          </div>
        )}

        {tab === "flags" && overview?.settings && (
          <Panel className="divide-y divide-border">
            {(Object.keys(overview.settings.featureFlags) as Array<keyof ApplicationSettings["featureFlags"]>).map((key) => {
              const active = overview.settings!.featureFlags[key];
              return (
                <div key={key} className="flex items-center justify-between px-5 py-4">
                  <div>
                    <div className="font-mono text-xs font-semibold text-ink">{key}</div>
                    <div className="text-[11px] text-ink-muted">Runtime platform capability switch</div>
                  </div>
                  <Button size="sm" variant={active ? "subtle" : "outline"} onClick={() => void toggleFlag(key)}>
                    {active ? "ON" : "OFF"}
                  </Button>
                </div>
              );
            })}
            <div className="flex items-start gap-2 bg-amber-soft px-5 py-3 text-xs text-amber">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Super Administrator privileges do not bypass patient medical record confidentiality policies.</span>
            </div>
          </Panel>
        )}
      </main>
    </div>
  );
}
