"use client";

import React from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { Hash, Lock, Plus, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { cn } from "../../lib/utils";
import { Avatar } from "../ui/Avatar";

interface ChannelsSidebarProps {
  onOpenCreateChannel: () => void;
  onOpenNewDM: () => void;
}

export const ChannelsSidebar: React.FC<ChannelsSidebarProps> = ({
  onOpenCreateChannel,
  onOpenNewDM,
}) => {
  const { currentWorkspace, channels, conversations, loadingChannels } =
    useWorkspace();
  const { user } = useAuth();
  const params = useParams();

  const activeChannelId = params?.channelId as string;
  const activeConversationId = params?.conversationId as string;

  return (
    <nav className="w-64 bg-[#350d36] dark:bg-[#1E2228] text-slate-300 flex flex-col flex-shrink-0 select-none border-r border-[#522653] dark:border-slate-800">
      {/* Workspace Header */}
      <div className="h-14 px-4 border-b border-[#522653] dark:border-slate-800 flex items-center justify-between hover:bg-white/5 transition-colors cursor-pointer group">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-black text-white truncate flex items-center gap-1.5">
            {currentWorkspace?.name || "Workspace"}
            <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-white transition-transform" />
          </h2>
          <p className="text-[11px] text-slate-400 truncate">
            slac.test/{currentWorkspace?.slug || "general"}
          </p>
        </div>
      </div>

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-5 no-scrollbar">
        {/* Channels Section */}
        <div>
          <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider group">
            <span className="flex items-center gap-1">Channels</span>
            <button
              onClick={onOpenCreateChannel}
              className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
              title="Create a channel"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-1 space-y-0.5">
            {loadingChannels ? (
              <div className="px-3 py-2 text-xs text-slate-400 flex items-center gap-2">
                <span className="animate-spin">⏳</span> Loading channels...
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
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                      isActive
                        ? "bg-[#1164A3] text-white"
                        : "text-slate-300 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <Icon className="w-4 h-4 opacity-70 flex-shrink-0" />
                    <span className="truncate">{chan.name}</span>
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
              className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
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
                // Identify other participant for direct DM
                const otherParticipant =
                  conv.participants?.find((p) => p.userId !== user?.id)
                    ?.user ||
                  conv.participants?.[0]?.user;

                const title =
                  conv.title ||
                  otherParticipant?.displayName ||
                  "Direct Message";

                return (
                  <Link
                    key={conv.id}
                    href={`/${currentWorkspace?.id}/conversations/${conv.id}`}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                      isActive
                        ? "bg-[#1164A3] text-white"
                        : "text-slate-300 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <Avatar
                      name={title}
                      size="sm"
                      status="ONLINE"
                      className="flex-shrink-0"
                    />
                    <span className="truncate">{title}</span>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </div>
    </nav>
  );
};
