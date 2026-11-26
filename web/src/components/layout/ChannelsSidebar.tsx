"use client";

import React, { useState } from "react";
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
  Check,
  X,
  Headphones,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { cn, getInitials } from "../../lib/utils";
import { Avatar } from "../ui/Avatar";
import { InviteMemberModal } from "../modals/InviteMemberModal";
import { WorkspaceMembersModal } from "../modals/WorkspaceMembersModal";
import { InvitationsReceivedModal } from "../modals/InvitationsReceivedModal";
import { useHuddle } from "../../context/HuddleContext";

interface ChannelsSidebarProps {
  onOpenCreateChannel: () => void;
  onOpenNewDM: () => void;
  onOpenCreateWorkspace?: () => void;
}

export const ChannelsSidebar: React.FC<ChannelsSidebarProps> = ({
  onOpenCreateChannel,
  onOpenNewDM,
  onOpenCreateWorkspace,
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
  const { user } = useAuth();
  const { userStatuses } = useSocket();
  const { activeHuddle } = useHuddle();
  const params = useParams();
  const router = useRouter();

  const [showWorkspaceMenu, setShowWorkspaceMenu] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteModalTab, setInviteModalTab] = useState<"invite" | "sent">("invite");
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [membersModalTab, setMembersModalTab] = useState<"members" | "invitations">("members");
  const [isReceivedInvitesOpen, setIsReceivedInvitesOpen] = useState(false);

  const activeChannelId = params?.channelId as string;
  const activeConversationId = params?.conversationId as string;
  const activeWs = currentWorkspace || (workspaces.length > 0 ? workspaces[0] : null);

  return (
    <>
      <nav className="w-64 bg-[#350d36] dark:bg-[#1E2228] text-slate-300 flex flex-col flex-shrink-0 select-none border-r border-[#522653] dark:border-slate-800">
        {/* Workspace Header with Dropdown */}
        <div className="relative">
          <div
            onClick={() => setShowWorkspaceMenu(!showWorkspaceMenu)}
            className="h-14 px-4 border-b border-[#522653] dark:border-slate-800 flex items-center justify-between hover:bg-white/5 transition-colors cursor-pointer group"
          >
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-black text-white truncate flex items-center gap-1.5">
                {activeWs?.name || "Workspace"}
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 group-hover:text-white transition-transform ${
                    showWorkspaceMenu ? "rotate-180" : ""
                  }`}
                />
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                slac.test/{activeWs?.slug || "general"}
              </p>
            </div>
            {/* Mobile close button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsMobileNavOpen?.(false);
              }}
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer ml-1"
              title="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Workspace Menu Dropdown */}
          {showWorkspaceMenu && (
            <div className="absolute top-15 left-3 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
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
                    onClick={() => {
                      setShowWorkspaceMenu(false);
                      if (!currentWorkspace) {
                        alert("Please create or select a workspace first.");
                        return;
                      }
                      setInviteModalTab("invite");
                      setIsInviteOpen(true);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#4A154B] dark:text-purple-400" />
                    <span>Invite people to workspace</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowWorkspaceMenu(false);
                      const wsId = currentWorkspace?.id || activeWs?.id;
                      if (!wsId) {
                        alert("Please select a workspace first.");
                        return;
                      }
                      router.push(`/${wsId}/invitations?tab=sent`);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Manage sent invitations</span>
                  </button>
                </>
              )}

              <button
                onClick={() => {
                  setShowWorkspaceMenu(false);
                  const wsId = currentWorkspace?.id || activeWs?.id;
                  if (wsId) {
                    router.push(`/${wsId}/invitations?tab=received`);
                  }
                }}
                className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                <span>Received invitations</span>
              </button>

              <button
                onClick={() => {
                  setShowWorkspaceMenu(false);
                  if (!currentWorkspace) {
                    alert("Please create or select a workspace first.");
                    return;
                  }
                  setMembersModalTab("members");
                  setIsMembersOpen(true);
                }}
                className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <span>Workspace members</span>
              </button>

              <button
                onClick={() => {
                  setShowWorkspaceMenu(false);
                  onOpenCreateChannel();
                }}
                className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-slate-500" />
                <span>Create a channel</span>
              </button>

              {/* Workspaces List / Switcher */}
              <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1.5 pb-1">
                <p className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Switch Workspace
                </p>
                {workspaces.map((ws) => {
                  const isCurrent = ws.id === currentWorkspace?.id;
                  return (
                    <button
                      key={ws.id}
                      onClick={() => {
                        setShowWorkspaceMenu(false);
                        selectWorkspace(ws.id);
                      }}
                      className={cn(
                        "w-full text-left px-3 py-1.5 text-xs font-medium flex items-center justify-between transition-colors cursor-pointer",
                        isCurrent
                          ? "bg-purple-50 dark:bg-purple-950/40 text-[#4A154B] dark:text-purple-300 font-semibold"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800",
                      )}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <div className="w-5 h-5 rounded bg-[#4A154B]/10 dark:bg-purple-900 text-[#4A154B] dark:text-purple-300 text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                          {getInitials(ws.name)}
                        </div>
                        <span className="truncate">{ws.name}</span>
                      </div>
                      {isCurrent && (
                        <Check className="w-3.5 h-3.5 text-[#4A154B] dark:text-purple-400 flex-shrink-0" />
                      )}
                    </button>
                  );
                })}

                {onOpenCreateWorkspace && (
                  <button
                    onClick={() => {
                      setShowWorkspaceMenu(false);
                      onOpenCreateWorkspace();
                    }}
                    className="w-full text-left px-3 py-1.5 mt-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-200 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-slate-400" />
                    <span>Create a new workspace</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Nav List */}
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-5 no-scrollbar">
          {/* Channels Section */}
          <div>
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider group">
              <span className="flex items-center gap-1">Channels</span>
              <button
                onClick={onOpenCreateChannel}
                className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Create a channel"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-1 space-y-0.5">
              {loadingChannels && channels.length === 0 ? (
                <div className="px-3 py-2 text-xs text-slate-400 flex items-center gap-2">
                  <div className="w-3 h-3 border-2 border-slate-400/30 border-t-white/80 rounded-full animate-spin flex-shrink-0" />
                  <span>Loading channels...</span>
                </div>
              ) : channels.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-400 italic">
                  No channels found
                </p>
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
                        "flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                        isActive
                          ? "bg-[#0084ff] text-white"
                          : "text-slate-300 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <Icon className="w-4 h-4 opacity-70 flex-shrink-0" />
                      <span className="truncate">{chan.name}</span>
                      {activeHuddle?.channelId === chan.id && (
                        <span className="flex items-center gap-1 text-[10px] text-emerald-300 font-bold ml-auto flex-shrink-0 animate-pulse bg-emerald-950/70 border border-emerald-500/40 px-1.5 py-0.5 rounded-full shadow-2xs">
                          <Headphones className="w-2.5 h-2.5 text-emerald-400" />
                          <span>Huddle</span>
                        </span>
                      )}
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
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider group">
              <span className="flex items-center gap-1">Direct Messages</span>
              <button
                onClick={onOpenNewDM}
                className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="New direct message"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-1 space-y-0.5">
              {conversations.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-400 italic">
                  No direct messages yet
                </p>
              ) : (
                conversations.map((conv) => {
                  const isActive = activeConversationId === conv.id;
                  const otherParticipant: any =
                    conv.participants?.find(
                      (p: any) => {
                        const uid = p.user?.id || p.userId;
                        return uid && uid !== user?.id;
                      },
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

                  const isDirect = !conv.type || conv.type === "DIRECT";
                  const title = isDirect
                    ? (otherUser?.displayName || otherUser?.email?.split("@")[0] || "Direct Message")
                    : (conv.name || (conv as any).title || otherUser?.displayName || "Group Message");

                  return (
                    <Link
                      key={conv.id}
                      href={`/${currentWorkspace?.id}/conversations/${conv.id}`}
                      onClick={() => setIsMobileNavOpen?.(false)}
                      className={cn(
                        "flex items-center gap-2.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors group",
                        isActive
                          ? "bg-[#0084ff] text-white"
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
    </>
  );
};
