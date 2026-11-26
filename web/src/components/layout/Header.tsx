"use client";

import React, { useState, useEffect } from "react";
import { Search, Hash, Lock, MapPin, Info, Menu, Folder, Pin, Sparkles } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { SearchModal } from "../modals/SearchModal";
import { UserStatusMenu } from "./UserStatusMenu";
import { ConversationMenu } from "../chat/ConversationMenu";
import { CallDropdown } from "../chat/CallDropdown";

interface HeaderProps {
  title?: string;
  topic?: string | null;
  isPrivate?: boolean;
  onOpenShareLocation?: () => void;
  onOpenChannelDetails?: () => void;
  // Modern Chat Concepts props
  isDirectConversation?: boolean;
  partnerName?: string;
  partnerAvatar?: string;
  partnerStatus?: "ONLINE" | "AWAY" | "DND" | "OFFLINE";
  isHistoryOn?: boolean;
  onToggleHistory?: () => void;
  onStartCall?: (isVideo?: boolean) => void;
  onSendMeetLink?: () => void;
  onStartHuddle?: () => void;
  isHuddleActive?: boolean;
  onToggleSharedDrawer?: () => void;
  isSharedDrawerOpen?: boolean;
  onOpenMembers?: () => void;
  onStartNewChat?: () => void;
  onDeleteConversation?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title = "General",
  topic,
  isPrivate = false,
  onOpenShareLocation,
  onOpenChannelDetails,
  isDirectConversation = false,
  partnerName,
  partnerAvatar,
  partnerStatus = "ONLINE",
  isHistoryOn = true,
  onToggleHistory,
  onStartCall,
  onSendMeetLink,
  onStartHuddle,
  isHuddleActive = false,
  onToggleSharedDrawer,
  isSharedDrawerOpen = false,
  onOpenMembers,
  onStartNewChat,
  onDeleteConversation,
}) => {
  const { currentWorkspace, toggleMobileNav } = useWorkspace();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 sm:px-6 flex items-center justify-between z-10 flex-shrink-0 gap-2">
        {/* Left Side: Title / ConversationMenu & Mobile Hamburger Menu */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={toggleMobileNav}
            aria-label="Open channels navigation"
            className="md:hidden p-1.5 -ml-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer flex-shrink-0"
            title="Open channels navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          {isDirectConversation && partnerName ? (
            <ConversationMenu
              partnerName={partnerName}
              partnerAvatar={partnerAvatar}
              partnerStatus={partnerStatus}
              isHistoryOn={isHistoryOn}
              onToggleHistory={onToggleHistory}
              onOpenSearch={() => setIsSearchOpen(true)}
              onOpenMembers={onOpenMembers}
              onStartNewChat={onStartNewChat}
              onDeleteConversation={onDeleteConversation}
            />
          ) : (
            <button
              onClick={onOpenChannelDetails}
              className={`flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base text-left rounded-lg p-1 -ml-1 transition-colors min-w-0 ${
                onOpenChannelDetails ? "hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" : ""
              }`}
            >
              {isPrivate ? (
                <Lock className="w-4 h-4 text-slate-500 flex-shrink-0" />
              ) : (
                <Hash className="w-4 h-4 text-slate-500 flex-shrink-0" />
              )}
              <span className="truncate">{title}</span>
              {onOpenChannelDetails && (
                <Info className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 transition-colors ml-0.5 flex-shrink-0" />
              )}
            </button>
          )}

          {topic && (
            <>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs md:max-w-md">
                {topic}
              </p>
            </>
          )}
        </div>

        {/* Right Side: Call Split Button, Shared Drawer, Pin, Status & Search */}
        <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
          {/* Quick Call Split Dropdown (matching Image 2 & 3) */}
          {onStartCall && onSendMeetLink && onStartHuddle && (
            <CallDropdown
              partnerName={partnerName || title}
              onStartCall={onStartCall}
              onSendMeetLink={onSendMeetLink}
              onStartHuddle={onStartHuddle}
              isHuddleActive={isHuddleActive}
            />
          )}

          {/* Shared Resources Drawer Button (matching Image 1, 2, 3) */}
          {onToggleSharedDrawer && (
            <button
              type="button"
              onClick={onToggleSharedDrawer}
              className={`p-2 rounded-lg transition-colors cursor-pointer flex-shrink-0 ${
                isSharedDrawerOpen
                  ? "bg-purple-100 dark:bg-purple-950/60 text-[#4A154B] dark:text-purple-300 border border-purple-300 dark:border-purple-800"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title="Shared files and links"
            >
              <Folder className="w-4 h-4" />
            </button>
          )}

          {/* Pin Button (matching Image 2 & 3) */}
          <button
            type="button"
            onClick={() => setIsPinned(!isPinned)}
            className={`p-2 rounded-lg transition-colors cursor-pointer flex-shrink-0 ${
              isPinned
                ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
            title={isPinned ? "Unpin items" : "Pinned items"}
          >
            <Pin className={`w-4 h-4 ${isPinned ? "fill-current" : ""}`} />
          </button>

          {/* User Presence & Status Dropdown */}
          <UserStatusMenu />

          {/* Search Trigger */}
          <button
            onClick={() => setIsSearchOpen(true)}
            className="flex items-center justify-center sm:justify-between gap-2 p-2 sm:px-3 sm:py-1.5 sm:w-36 md:w-52 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-400 hover:border-slate-400 transition-colors cursor-pointer text-left flex-shrink-0"
            title="Search workspace (⌘K)"
          >
            <div className="flex items-center gap-2 truncate">
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-400 flex-shrink-0" />
              <span className="hidden sm:inline truncate">Search...</span>
            </div>
            <kbd className="hidden md:inline-block font-mono text-[10px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-1 rounded text-slate-400">
              ⌘K
            </kbd>
          </button>
        </div>
      </header>

      {/* Workspace Search Modal */}
      <SearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </>
  );
};
