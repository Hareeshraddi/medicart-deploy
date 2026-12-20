"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Send, Sparkles, X } from "lucide-react";
import type { PublicUser } from "@/types/domain";
import { ROLE_META } from "@/lib/constants";
import { Button, Input } from "@/components/primitives/ui";

interface Message {
  role: "user" | "assistant";
  text: string;
}

export function AssistantDrawer({
  open,
  onOpenChange,
  user,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: PublicUser | null;
}) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      text: user
        ? `Ready inside ${ROLE_META[user.primaryRole].brandTitle}. Ask about medicines, orders, or prescriptions within your authorized scope. (Local non-AI deterministic fallback active when no external AI key is configured.)`
        : "Welcome to the MEDICART Assistant. Ask me about any medicine reference like Dolo 650 or Pan-D. I never diagnose or prescribe.",
    },
  ]);

  const send = async (promptText?: string) => {
    const prompt = (promptText ?? input).trim();
    if (!prompt) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: prompt }]);
    setLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const json = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: json.ok ? json.data.reply : json.error?.message ?? "Unable to respond right now.",
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Local assistant request failed. Check server availability." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[1px]" />
        <Dialog.Content className="fixed bottom-0 right-0 top-0 z-50 flex w-full max-w-md flex-col border-l border-border-strong bg-surface shadow-2xl">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-pine-soft text-pine">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <Dialog.Title className="text-sm font-semibold text-ink">
                  MEDICART Assistant
                </Dialog.Title>
                <p className="font-mono text-[10px] text-ink-subtle uppercase">
                  Role-scoped · Non-diagnostic fallback
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded p-1.5 text-ink-muted hover:bg-stone hover:text-ink"
              aria-label="Close assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={
                  m.role === "user"
                    ? "ml-auto max-w-[85%] rounded-lg bg-pine px-3.5 py-2.5 text-xs leading-relaxed text-white"
                    : "mr-auto max-w-[90%] rounded-lg border border-border bg-canvas px-3.5 py-2.5 text-xs leading-relaxed text-ink"
                }
              >
                {m.text}
              </div>
            ))}
            {loading && (
              <div className="mr-auto rounded-lg border border-border bg-canvas px-3.5 py-2 text-xs text-ink-subtle">
                Searching authorized scope…
              </div>
            )}
          </div>

          <div className="border-t border-border bg-canvas p-4">
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {["Dolo 650", "My orders", "Prescriptions"].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => void send(chip)}
                  className="rounded border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-muted hover:border-pine hover:text-pine"
                >
                  {chip}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
              className="flex gap-2"
            >
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about a medicine or workflow…"
              />
              <Button type="submit" size="icon" disabled={loading || !input.trim()} aria-label="Send">
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
