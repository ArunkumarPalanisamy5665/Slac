"use client";

import React, { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { Avatar } from "../ui/Avatar";
import {
  Plus,
  LogOut,
  Wifi,
  WifiOff,
  Settings,
  Mail,
  MessageSquare,
  Globe,
  Command,
  UserPlus,
  Layers,
} from "lucide-react";
import { cn, getInitials } from "../../lib/utils";
import { UserSettingsModal } from "../modals/UserSettingsModal";
import { InvitationsReceivedModal } from "../modals/InvitationsReceivedModal";
import { ThemeToggle } from "../ui/ThemeToggle";
import { apiClient } from "../../lib/api-client";

interface WorkspaceSidebarProps {
  onOpenCreateWorkspace: () => void;
  onOpenCommandPalette?: () => void;
}

export const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
  onOpenCreateWorkspace,
  onOpenCommandPalette,
}) => {
  const { workspaces, currentWorkspace, selectWorkspace, refreshWorkspaces } =
    useWorkspace();
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();
  const router = useRouter();
  const pathname = usePathname();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isInvitationsOpen, setIsInvitationsOpen] = useState(false);
  const [receivedCount, setReceivedCount] = useState<number>(0);

  useEffect(() => {
    if (!user) return;
    const fetchInvites = async () => {
      try {
        const data = await apiClient.listReceivedInvitations();
        setReceivedCount(data?.length || 0);
      } catch {
        // ignore
      }
    };
    fetchInvites();
    const interval = setInterval(fetchInvites, 5000);
    return () => clearInterval(interval);
  }, [user]);

  // Ensure workspaces list is always populated
  useEffect(() => {
    if (user && workspaces.length === 0) {
      refreshWorkspaces();
    }
  }, [user, workspaces.length, refreshWorkspaces]);

  const displayedWorkspaces =
    workspaces.length > 0
      ? workspaces
      : currentWorkspace
      ? [currentWorkspace]
      : [];

  const activeWsId = currentWorkspace?.id || workspaces[0]?.id;
  const isMailMode = Boolean(pathname?.includes("/mail"));
  const isDomainsMode = Boolean(pathname?.includes("/domains"));
  const isChatMode = !isMailMode && !isDomainsMode;

  return (
    <aside className="w-[70px] bg-[#0F172A] dark:bg-[#070B14] flex flex-col items-center py-3 select-none flex-shrink-0 z-20 border-r border-slate-800/80">
      {/* Brand Mark */}
      <div
        className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-teal-500 text-white flex items-center justify-center shadow-lg shadow-indigo-950/50 mb-3 flex-shrink-0"
        title="Unified Communication OS"
      >
        <Layers className="w-5 h-5" />
      </div>

      {/* Mode Switcher: Chat | Mail | Domains */}
      {activeWsId && (
        <div className="w-full px-2.5 pb-3 mb-3 border-b border-slate-800 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => router.push(`/${activeWsId}`)}
            title="Chat (Channels & DMs)"
            className={cn(
              "w-11 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer",
              isChatMode
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/40"
                : "text-slate-400 hover:text-white hover:bg-white/10",
            )}
          >
            <MessageSquare className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => router.push(`/${activeWsId}/mail`)}
            title="Unified Mail Inbox"
            className={cn(
              "w-11 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer",
              isMailMode
                ? "bg-teal-600 text-white shadow-md shadow-teal-900/40"
                : "text-slate-400 hover:text-white hover:bg-white/10",
            )}
          >
            <Mail className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => router.push(`/${activeWsId}/domains`)}
            title="Custom Domains & Routing"
            className={cn(
              "w-11 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer",
              isDomainsMode
                ? "bg-sky-600 text-white shadow-md shadow-sky-900/40"
                : "text-slate-400 hover:text-white hover:bg-white/10",
            )}
          >
            <Globe className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workspace Icons */}
      <div className="flex-1 w-full flex flex-col items-center space-y-2.5 overflow-y-auto no-scrollbar">
        {displayedWorkspaces.map((ws) => {
          const isActive = currentWorkspace?.id === ws.id;
          return (
            <div key={ws.id} className="relative group w-full flex justify-center">
              {/* Active Pill Indicator */}
              <span
                className={cn(
                  "absolute left-0 top-1/2 -translate-y-1/2 w-1 bg-indigo-400 rounded-r-md transition-all duration-200",
                  isActive
                    ? "h-8 opacity-100"
                    : "h-0 opacity-0 group-hover:h-4 group-hover:opacity-75",
                )}
              />

              <button
                onClick={() => selectWorkspace(ws.id)}
                className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs transition-all duration-150 cursor-pointer shadow-md",
                  isActive
                    ? "bg-white text-slate-900 ring-2 ring-indigo-500/70"
                    : "bg-slate-800 text-slate-200 hover:bg-indigo-600 hover:text-white",
                )}
                title={ws.name}
              >
                {ws.iconUrl ? (
                  <img
                    src={ws.iconUrl}
                    alt={ws.name}
                    className="w-full h-full rounded-xl object-cover"
                  />
                ) : (
                  getInitials(ws.name)
                )}
              </button>
            </div>
          );
        })}

        {/* Add Workspace Button */}
        <button
          onClick={onOpenCreateWorkspace}
          className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/15 border border-dashed border-slate-600 text-slate-300 flex items-center justify-center transition-all cursor-pointer group"
          title="Add a workspace"
        >
          <Plus className="w-4 h-4 text-slate-300 group-hover:text-white transition-transform group-hover:scale-110" />
        </button>

        {/* Received Workspace Invitations Button */}
        <button
          onClick={() => setIsInvitationsOpen(true)}
          className="relative w-10 h-10 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 flex items-center justify-center transition-all cursor-pointer group"
          title={receivedCount > 0 ? `${receivedCount} Workspace Invitations Received` : "Workspace Invitations"}
        >
          <UserPlus className="w-4 h-4 text-slate-300 group-hover:text-white transition-transform group-hover:scale-110" />
          {receivedCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-xs animate-pulse">
              {receivedCount}
            </span>
          )}
        </button>
      </div>

      {/* Command Palette, Theme Toggle, Connection & User Profile */}
      <div className="pt-3 border-t border-slate-800 w-full flex flex-col items-center gap-2 relative">
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Command Palette (Ctrl/Cmd + K)"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Command className="w-4 h-4" />
          </button>
        )}

        <ThemeToggle />

        {/* Connection status indicator */}
        <div
          className="cursor-help"
          title={isConnected ? "Real-time connected" : "Reconnecting..."}
        >
          {isConnected ? (
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 block ring-2 ring-emerald-400/30 animate-pulse" />
          ) : (
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 block ring-2 ring-amber-400/30" />
          )}
        </div>

        {/* User Avatar with Profile Menu */}
        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            data-testid="user-avatar-btn"
            className="cursor-pointer focus:outline-none"
          >
            <Avatar
              name={user?.displayName || user?.email}
              src={user?.avatarUrl}
              size="md"
              status={isConnected ? "ONLINE" : "OFFLINE"}
              className="hover:ring-2 hover:ring-white/40 transition-all"
            />
          </button>

          {showUserMenu && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShowUserMenu(false)}
              />
              <div className="absolute bottom-2 left-14 z-40 w-64 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 p-3 text-slate-800 dark:text-slate-100 animate-in fade-in zoom-in-95 duration-100">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <Avatar
                    name={user?.displayName || user?.email}
                    src={user?.avatarUrl}
                    size="md"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold truncate">
                      {user?.displayName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {user?.email}
                    </p>
                  </div>
                </div>

                <div className="py-2 text-xs flex items-center justify-between text-slate-500">
                  <span>Connection:</span>
                  <span
                    className={cn(
                      "font-semibold flex items-center gap-1",
                      isConnected ? "text-emerald-600" : "text-amber-600",
                    )}
                  >
                    {isConnected ? (
                      <>
                        <Wifi className="w-3.5 h-3.5" /> Online
                      </>
                    ) : (
                      <>
                        <WifiOff className="w-3.5 h-3.5" /> Reconnecting
                      </>
                    )}
                  </span>
                </div>

                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    const wsId = currentWorkspace?.id || workspaces[0]?.id;
                    if (wsId) {
                      router.push(`/${wsId}/invitations?tab=received`);
                    }
                  }}
                  className="w-full mt-2 flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> Received Invitations
                  </div>
                  {receivedCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 font-bold">
                      {receivedCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    setIsSettingsOpen(true);
                  }}
                  className="w-full mt-1 flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer text-left"
                >
                  <Settings className="w-3.5 h-3.5" /> Profile & Preferences
                </button>

                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    logout();
                  }}
                  className="w-full mt-1 flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer text-left"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign out
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <UserSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      <InvitationsReceivedModal
        isOpen={isInvitationsOpen}
        onClose={() => {
          setIsInvitationsOpen(false);
          apiClient
            .listReceivedInvitations()
            .then((d) => setReceivedCount(d?.length || 0))
            .catch(() => {});
        }}
      />
    </aside>
  );
};
