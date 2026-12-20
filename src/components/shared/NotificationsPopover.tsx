"use client";

import React, { useEffect, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Bell, CheckCheck } from "lucide-react";
import type { Notification } from "@/types/domain";
import { formatIST } from "@/lib/utils";
import { useAuth } from "./AppProviders";

export function NotificationsPopover({ inverted = false }: { inverted?: boolean }) {
  const { unreadNotifications, refreshAuth } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);

  const load = async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      const json = await res.json();
      if (json.ok) setItems(json.data.notifications ?? []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (open) void load();
  }, [open]);

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await load();
    await refreshAuth();
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={
            inverted
              ? "relative inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-control-border text-neutral-300 hover:bg-control-surface hover:text-white"
              : "relative inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-border bg-surface text-ink-muted hover:text-ink"
          }
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          {unreadNotifications > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-vermilion px-1 font-mono text-[9.5px] font-semibold text-white">
              {unreadNotifications}
            </span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-80 overflow-hidden rounded-xl border border-border-strong bg-surface shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-border bg-canvas px-4 py-2.5">
            <span className="text-xs font-semibold text-ink">Notifications</span>
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-pine hover:underline"
            >
              <CheckCheck className="h-3 w-3" /> Mark all read
            </button>
          </div>
          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-ink-muted">
                You&apos;re all caught up.
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={n.read ? "px-4 py-3" : "bg-pine-soft/45 px-4 py-3"}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-ink">{n.title}</p>
                    {!n.read && <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-pine" />}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">{n.message}</p>
                  <p className="mt-1 font-mono text-[10px] text-ink-subtle">{formatIST(n.createdAt)}</p>
                </div>
              ))
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
