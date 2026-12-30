"use client";

import React, { useState, useEffect } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import {
  Hash,
  Lock,
  Plus,
  ChevronDown,
  UserPlus,
  Users,
  Clock,
  Mail,
  X,
  Settings,
  LogOut,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { cn, getInitials } from "../../lib/utils";
import { Avatar } from "../ui/Avatar";
import { InviteMemberModal } from "../modals/InviteMemberModal";
import { WorkspaceMembersModal } from "../modals/WorkspaceMembersModal";
import { InvitationsReceivedModal } from "../modals/InvitationsReceivedModal";
import { UserSettingsModal } from "../modals/UserSettingsModal";
import { apiClient } from "../../lib/api-client";

interface MobileSidebarProps {
  onOpenCreateChannel: () => void;
  onOpenNewDM: () => void;
  onOpenCreateWorkspace: () => void;
  className?: string;
  isDrawer?: boolean;
}

export const MobileSidebar: React.FC<MobileSidebarProps> = ({
  onOpenCreateChannel,
  onOpenNewDM,
  onOpenCreateWorkspace,
  className,
  isDrawer = true,
}) => {
  const {
    currentWorkspace,
    workspaces,
    selectWorkspace,
    channels,
    conversations,
    members,
    loadingChannels,
    setIsMobileNavOpen,
  } = useWorkspace();
  const { user, logout } = useAuth();
  const { userStatuses, isConnected } = useSocket();
  const params = useParams();
  const router = useRouter();

  const [showWorkspaceMenu, setShowWorkspaceMenu] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteModalTab, setInviteModalTab] = useState<"invite" | "sent">("invite");
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [membersModalTab, setMembersModalTab] = useState<"members" | "invitations">("members");
  const [isReceivedInvitesOpen, setIsReceivedInvitesOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [receivedCount, setReceivedCount] = useState<number>(0);

  const activeChannelId = params?.channelId as string;
  const activeConversationId = params?.conversationId as string;
  const activeWs = currentWorkspace || (workspaces.length > 0 ? workspaces[0] : null);

  useEffect(() => {
    if (!user) return;
    const fetchInvites = async () => {
      try {
        const data = await apiClient.listReceivedInvitations();
        setReceivedCount(data?.length || 0);
      } catch {}
    };
    fetchInvites();
    const interval = setInterval(fetchInvites, 5000);
    return () => clearInterval(interval);
  }, [user]);

  const displayedWorkspaces =
    workspaces.length > 0
      ? workspaces
      : currentWorkspace
      ? [currentWorkspace]
      : [];

  return (
    <>
      <nav
        className={cn(
          "w-[310px] max-w-[88vw] h-full bg-[#111827] dark:bg-[#1A1D21] text-slate-200 flex flex-col flex-shrink-0 select-none border-r border-[#1E293B] dark:border-slate-800 shadow-2xl",
          className,
        )}
      >
        {/* 1. Mobile Top Header: Active Workspace Card & Close Button */}
        <div className="relative border-b border-[#1E293B] dark:border-slate-800 bg-[#0F172A]/80 dark:bg-[#16181D]">
          <div className="h-16 px-4 flex items-center justify-between gap-2">
            {/* Workspace trigger */}
            <div
              onClick={() => setShowWorkspaceMenu(!showWorkspaceMenu)}
              className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer hover:opacity-90 transition-opacity"
            >
              {/* Workspace Badge Icon */}
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white font-black text-sm flex items-center justify-center flex-shrink-0 shadow-md">
                {activeWs ? getInitials(activeWs.name) : "SL"}
              </div>

              {/* Workspace Title & Slug */}
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-black text-white truncate flex items-center gap-1.5 leading-tight">
                  <span className="truncate">{activeWs?.name || "Workspace"}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      showWorkspaceMenu ? "rotate-180" : ""
                    }`}
                  />
                </h2>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  slac.test/{activeWs?.slug || "general"}
                </p>
              </div>
            </div>

            {/* Close Drawer Button (visible when rendered inside slide-over drawer) */}
            {isDrawer && (
              <button
                type="button"
                onClick={() => setIsMobileNavOpen?.(false)}
                className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex-shrink-0"
                title="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Workspace Dropdown Menu */}
          {showWorkspaceMenu && (
            <div className="absolute top-full left-3 right-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl py-2 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {activeWs?.name || "Workspace"}
                </p>
                <p className="text-[10px] text-slate-400">
                  Role: {activeWs?.role || "Member"}
                </p>
              </div>

              {(activeWs?.role === "OWNER" || activeWs?.role === "ADMIN") && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowWorkspaceMenu(false);
                      setInviteModalTab("invite");
                      setIsInviteOpen(true);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4 text-[#4F46E5] dark:text-purple-400" />
                    <span>Invite people to workspace</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowWorkspaceMenu(false);
                      setIsMobileNavOpen?.(false);
                      const wsId = currentWorkspace?.id || activeWs?.id;
                      if (!wsId) {
                        alert("Please select a workspace first.");
                        return;
                      }
                      router.push(`/${wsId}/invitations?tab=sent`);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-slate-500" />
                    <span>Manage sent invitations</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowWorkspaceMenu(false);
                  setMembersModalTab("members");
                  setIsMembersOpen(true);
                }}
                className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
              >
                <Users className="w-4 h-4 text-slate-500" />
                <span>Workspace members</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowWorkspaceMenu(false);
                  setIsMobileNavOpen?.(false);
                  const wsId = currentWorkspace?.id || activeWs?.id;
                  if (wsId) {
                    router.push(`/${wsId}/invitations?tab=received`);
                  }
                }}
                className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-slate-500" />
                  <span>Received invitations</span>
                </div>
                {receivedCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                    {receivedCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowWorkspaceMenu(false);
                  onOpenCreateWorkspace();
                }}
                className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer border-t border-slate-100 dark:border-slate-800 mt-1"
              >
                <Plus className="w-4 h-4 text-slate-500" />
                <span>Create a new workspace</span>
              </button>
            </div>
          )}
        </div>

        {/* 2. Workspace Horizontal Quick-Switch Strip */}
        <div className="px-3.5 py-2.5 border-b border-[#1E293B]/60 dark:border-slate-800/80 bg-[#111827]/90 flex items-center gap-2 overflow-x-auto no-scrollbar flex-shrink-0">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mr-1">
            Workspaces:
          </span>
          {displayedWorkspaces.map((ws) => {
            const isCurrent = currentWorkspace?.id === ws.id;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => {
                  selectWorkspace(ws.id);
                  setIsMobileNavOpen?.(false);
                }}
                className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold transition-all cursor-pointer flex-shrink-0",
                  isCurrent
                    ? "bg-white text-[#0F172A] shadow-md ring-2 ring-sky-400 scale-105"
                    : "bg-white/10 hover:bg-white/20 text-white",
                )}
                title={ws.name}
              >
                {getInitials(ws.name)}
              </button>
            );
          })}

          {/* Add Workspace Button */}
          <button
            type="button"
            onClick={() => {
              setIsMobileNavOpen?.(false);
              onOpenCreateWorkspace();
            }}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer flex-shrink-0"
            title="Create new workspace"
          >
            <Plus className="w-4 h-4" />
          </button>

          {/* Received Invites Button */}
          <button
            type="button"
            onClick={() => {
              setIsMobileNavOpen?.(false);
              const wsId = currentWorkspace?.id || activeWs?.id;
              if (wsId) {
                router.push(`/${wsId}/invitations?tab=received`);
              }
            }}
            className="relative w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer flex-shrink-0 ml-auto"
            title="Received invitations"
          >
            <Mail className="w-4 h-4" />
            {receivedCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-3.5 h-3.5 px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                {receivedCount}
              </span>
            )}
          </button>
        </div>

        {/* 3. Navigation List (Channels & Direct Messages) */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5 no-scrollbar">
          {/* Channels Section */}
          <div>
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              <span>Channels</span>
              <button
                type="button"
                onClick={() => {
                  setIsMobileNavOpen?.(false);
                  onOpenCreateChannel();
                }}
                className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Create a channel"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-1 space-y-0.5">
              {loadingChannels && channels.length === 0 ? (
                <div className="px-3 py-2 text-xs text-slate-400 flex items-center gap-2">
                  <div className="w-3 h-3 border-2 border-slate-400/30 border-t-white rounded-full animate-spin flex-shrink-0" />
                  <span>Loading channels...</span>
                </div>
              ) : channels.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-400 italic">No channels found</p>
              ) : (
                channels.map((chan) => {
                  const isActive = activeChannelId === chan.id;
                  const Icon = chan.type === "PRIVATE" ? Lock : Hash;
                  return (
                    <Link
                      key={chan.id}
                      href={`/${currentWorkspace?.id}/channels/${chan.id}`}
                      onClick={() => setIsMobileNavOpen?.(false)}
                      className={cn(
                        "flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                        isActive
                          ? "bg-[#0084ff] text-white shadow-xs"
                          : "text-slate-300 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <Icon className="w-4 h-4 opacity-70 flex-shrink-0" />
                      <span className="truncate">{chan.name}</span>
                      {chan.isRemoved ? (
                        <span className="text-[9px] bg-rose-950/80 text-rose-300 border border-rose-800/60 px-1 py-0.2 rounded ml-auto flex-shrink-0 font-medium">
                          removed
                        </span>
                      ) : chan.isArchived ? (
                        <span className="text-[9px] bg-slate-700/60 text-slate-300 px-1 rounded ml-auto">
                          archived
                        </span>
                      ) : null}
                    </Link>
                  );
                })
              )}
            </div>
          </div>

          {/* Direct Messages Section */}
          <div>
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              <span>Direct Messages</span>
              <button
                type="button"
                onClick={() => {
                  setIsMobileNavOpen?.(false);
                  onOpenNewDM();
                }}
                className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="New direct message"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-1 space-y-0.5">
              {conversations.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-400 italic">No direct messages yet</p>
              ) : (
                conversations.map((conv) => {
                  const isActive = activeConversationId === conv.id;
                  const otherParticipant: any =
                    conv.participants?.find(
                      (p: any) => (p.user?.id || p.userId || p.id) !== user?.id,
                    ) || conv.participants?.[0];

                  const otherUser = otherParticipant?.user || otherParticipant;
                  const otherUserId = otherUser?.id || otherParticipant?.userId;
                  const statusInfo = otherUserId ? userStatuses[otherUserId] : undefined;
                  const liveStatusText = statusInfo?.statusText !== undefined ? statusInfo.statusText : otherUser?.statusText;
                  const matchedMember = members?.find((m: any) => (m.userId || m.user?.id) === otherUserId);
                  const isPresenceHidden =
                    statusInfo?.showOnlinePresence === false ||
                    otherUser?.privacySetting?.showOnlinePresence === false ||
                    otherParticipant?.privacySetting?.showOnlinePresence === false ||
                    (matchedMember as any)?.user?.privacySetting?.showOnlinePresence === false;
                  const livePresence = isPresenceHidden ? "OFFLINE" : (statusInfo?.presence || "OFFLINE");
                  const otherAvatar = (statusInfo as any)?.avatarUrl || otherUser?.avatarUrl;

                  const title =
                    conv.name ||
                    (conv as any).title ||
                    otherUser?.displayName ||
                    otherUser?.email?.split("@")[0] ||
                    "Direct Message";

                  return (
                    <Link
                      key={conv.id}
                      href={`/${currentWorkspace?.id}/conversations/${conv.id}`}
                      onClick={() => setIsMobileNavOpen?.(false)}
                      className={cn(
                        "flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors group",
                        isActive
                          ? "bg-[#0084ff] text-white shadow-xs"
                          : "text-slate-300 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <Avatar
                        name={title}
                        src={otherAvatar}
                        size="sm"
                        status={livePresence}
                        className="flex-shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate">{title}</span>
                          {liveStatusText && (
                            <span className="text-[11px] flex-shrink-0" title={liveStatusText}>
                              {liveStatusText.slice(0, 2)}
                            </span>
                          )}
                        </div>
                        {conv.lastMessage && conv.lastMessage.content !== "[This message was deleted]" ? (
                          <p
                            className={cn(
                              "text-[10px] truncate leading-tight font-normal mt-0.5",
                              isActive
                                ? "text-blue-100"
                                : conv.lastMessage.content.includes("Missed") || conv.lastMessage.content.includes("📵")
                                ? "text-rose-400 font-medium"
                                : conv.lastMessage.content.includes("call ended") || conv.lastMessage.content.includes("📞") || conv.lastMessage.content.includes("📹")
                                ? "text-emerald-400 font-medium"
                                : "text-slate-400"
                            )}
                            title={conv.lastMessage.content.replace(/\s+/g, " ").trim()}
                          >
                            {conv.lastMessage.content.replace(/\s+/g, " ").trim()}
                          </p>
                        ) : liveStatusText ? (
                          <p className="text-[10px] text-slate-300/80 truncate leading-tight font-normal mt-0.5" title={liveStatusText}>
                            {liveStatusText}
                          </p>
                        ) : null}
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* 4. Bottom Mobile User Card */}
        <div className="p-3 border-t border-[#1E293B] dark:border-slate-800 bg-[#0F172A]/90 dark:bg-[#16181D] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Avatar
              name={user?.displayName || "You"}
              src={user?.avatarUrl}
              size="sm"
              status={isConnected ? "ONLINE" : "AWAY"}
              className="flex-shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">
                {user?.displayName || "User"}
              </p>
              <p className="text-[10px] text-emerald-400 font-medium truncate">
                {isConnected ? "Active" : "Connecting..."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsMobileNavOpen?.(false);
                setIsSettingsOpen(true);
              }}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              title="Preferences & settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="p-1.5 text-rose-300 hover:text-rose-100 hover:bg-rose-950/60 rounded-lg transition-colors cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </nav>

      {/* Modals */}
      <InviteMemberModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        initialTab={inviteModalTab}
      />
      <WorkspaceMembersModal
        isOpen={isMembersOpen}
        onClose={() => setIsMembersOpen(false)}
        initialTab={membersModalTab}
      />
      <InvitationsReceivedModal
        isOpen={isReceivedInvitesOpen}
        onClose={() => setIsReceivedInvitesOpen(false)}
      />
      <UserSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
    </>
  );
};
