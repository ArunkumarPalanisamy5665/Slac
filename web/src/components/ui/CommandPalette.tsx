"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  MessageSquare,
  Mail,
  Globe,
  UserPlus,
  Plus,
  X,
  ArrowRight,
  Mic,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenCreateWorkspace?: () => void;
}

interface CommandItem {
  id: string;
  label: string;
  subtitle: string;
  group: "Modes" | "Actions";
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onOpenCreateWorkspace,
}) => {
  const router = useRouter();
  const { currentWorkspace, workspaces } = useWorkspace();
  const [query, setQuery] = useState("");
  const wsId = currentWorkspace?.id || workspaces[0]?.id;

  useEffect(() => {
    if (isOpen) setQuery("");
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];
    if (wsId) {
      items.push(
        {
          id: "mode-chat",
          label: "Go to Chat",
          subtitle: "Channels, DMs & Threads",
          group: "Modes",
          icon: <MessageSquare className="w-4 h-4 text-indigo-500" />,
          action: () => router.push(`/${wsId}`),
        },
        {
          id: "mode-mail",
          label: "Go to Unified Mail",
          subtitle: "Personal & shared team inbox",
          group: "Modes",
          icon: <Mail className="w-4 h-4 text-teal-500" />,
          action: () => router.push(`/${wsId}/mail`),
        },
        {
          id: "mode-domains",
          label: "Go to Custom Domains & Routing",
          subtitle: "DNS verification, MX/SPF/DKIM & chat↔email rules",
          group: "Modes",
          icon: <Globe className="w-4 h-4 text-sky-500" />,
          action: () => router.push(`/${wsId}/domains`),
        },
        {
          id: "action-invites",
          label: "Manage Invitations",
          subtitle: "Review sent and received workspace invites",
          group: "Actions",
          icon: <UserPlus className="w-4 h-4 text-emerald-500" />,
          action: () => router.push(`/${wsId}/invitations`),
        },
      );
    }

    if (onOpenCreateWorkspace) {
      items.push({
        id: "action-new-ws",
        label: "Create New Workspace",
        subtitle: "Spin up a new B2B team environment",
        group: "Actions",
        icon: <Plus className="w-4 h-4 text-indigo-500" />,
        action: onOpenCreateWorkspace,
      });
    }

    items.push({
      id: "action-voice-hint",
      label: "Voice-to-Text Dictation",
      subtitle: "Available inside composers (Hybrid Web Speech + Whisper)",
      group: "Actions",
      icon: <Mic className="w-4 h-4 text-rose-500" />,
      action: () => {
        if (wsId) router.push(`/${wsId}`);
      },
    });

    return items;
  }, [wsId, router, onOpenCreateWorkspace]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q),
    );
  }, [commands, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 flex-shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to Chat, Mail, Domains, or actions..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">
              No matching commands for &ldquo;{query}&rdquo;
            </p>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onClose();
                  item.action();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer group"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0">
                  {item.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.subtitle}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-500 transition-colors" />
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-400">
          <span>Command Palette</span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
};
