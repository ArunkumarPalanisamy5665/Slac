"use client";

import React, { useState, useRef, useEffect } from "react";
import { Avatar } from "../ui/Avatar";
import {
  ChevronDown,
  ExternalLink,
  Search,
  Users,
  Grid,
  MessageSquarePlus,
  BookmarkCheck,
  Pin,
  BellOff,
  Bell,
  Clock,
  Ban,
  EyeOff,
  Trash2,
  Check,
} from "lucide-react";

interface ConversationMenuProps {
  partnerName: string;
  partnerAvatar?: string;
  partnerStatus?: "ONLINE" | "AWAY" | "DND" | "OFFLINE";
  isHistoryOn?: boolean;
  onToggleHistory?: () => void;
  onOpenSearch?: () => void;
  onOpenMembers?: () => void;
  onStartNewChat?: () => void;
  onDeleteConversation?: () => void;
}

export const ConversationMenu: React.FC<ConversationMenuProps> = ({
  partnerName,
  partnerAvatar,
  partnerStatus = "ONLINE",
  isHistoryOn = true,
  onToggleHistory,
  onOpenSearch,
  onOpenMembers,
  onStartNewChat,
  onDeleteConversation,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isUnread, setIsUnread] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleOpenPopup = () => {
    window.open(window.location.href, "_blank", "width=600,height=750,menubar=no,toolbar=no");
    setIsOpen(false);
  };

  return (
    <div className="relative inline-flex items-center" ref={menuRef}>
      {/* Trigger: Avatar with Status + Name + Chevron */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer group text-left min-w-0"
        title="Conversation options"
      >
        <Avatar
          name={partnerName}
          src={partnerAvatar}
          size="sm"
          status={partnerStatus}
          className="flex-shrink-0"
        />

        <div className="flex items-center gap-1 min-w-0">
          <span className="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base truncate max-w-[140px] sm:max-w-[220px]">
            {partnerName}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-transform duration-150 flex-shrink-0 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {/* Dropdown Menu matching Image 4 */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-72 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 py-2 z-50 animate-in fade-in zoom-in-95 duration-100 max-h-[85vh] overflow-y-auto">
          {/* SECTION 1: Window & Search */}
          <div className="px-1.5 space-y-0.5">
            <button
              type="button"
              onClick={handleOpenPopup}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 flex-shrink-0" />
              <span>Open chat in a pop-up</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenSearch?.();
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <Search className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 flex-shrink-0" />
              <span>Search in this chat</span>
            </button>
          </div>

          <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

          {/* SECTION 2: People & Collaborations */}
          <div className="px-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenMembers?.();
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <Users className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 flex-shrink-0" />
              <span>View members</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                alert("Apps & integrations available: Google Drive, GitHub, Jira, Trello, and Zapier bots.");
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <Grid className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 flex-shrink-0" />
              <span>Apps & integrations</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onStartNewChat?.();
              }}
              className="w-full flex items-start gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <MessageSquarePlus className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 mt-0.5 flex-shrink-0" />
              <div>
                <p className="leading-tight">Start a new chat</p>
                <p className="text-[11px] text-slate-400 font-normal">Start with these people & add more</p>
              </div>
            </button>
          </div>

          <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

          {/* SECTION 3: Notification, Pins & History */}
          <div className="px-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setIsUnread(!isUnread);
                setIsOpen(false);
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <BookmarkCheck className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 flex-shrink-0" />
                <span>Mark as unread</span>
              </div>
              {isUnread && <Check className="w-3.5 h-3.5 text-blue-600" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPinned(!isPinned);
                setIsOpen(false);
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Pin className={`w-4 h-4 ${isPinned ? "fill-purple-600 text-purple-600" : "text-slate-400"}`} />
                <span>{isPinned ? "Unpin conversation" : "Pin"}</span>
              </div>
              {isPinned && <span className="text-[10px] text-purple-600 font-bold uppercase">Pinned</span>}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMuted(!isMuted);
                setIsOpen(false);
              }}
              className="w-full flex items-start gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <BellOff className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 mt-0.5 flex-shrink-0" />
              <div>
                <p className="leading-tight">{isMuted ? "Unmute notifications" : "Mute"}</p>
                <p className="text-[11px] text-slate-400 font-normal">
                  {isMuted ? "Notifications active" : "Pause notifications"}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-full flex items-start gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <Bell className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 mt-0.5 flex-shrink-0" />
              <div>
                <p className="leading-tight">Notifications</p>
                <p className="text-[11px] text-slate-400 font-normal">All</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleHistory?.();
                setIsOpen(false);
              }}
              className="w-full flex items-start gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <Clock className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 mt-0.5 flex-shrink-0" />
              <div>
                <p className="leading-tight">
                  {isHistoryOn ? "Turn off history" : "Turn on history"}
                </p>
                <p className="text-[11px] text-slate-400 font-normal">
                  {isHistoryOn ? "Deletes new messages in 24 hours" : "Messages saved permanently"}
                </p>
              </div>
            </button>
          </div>

          <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

          {/* SECTION 4: Moderation & Destructive Actions */}
          <div className="px-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                alert(`Blocked messages from ${partnerName}.`);
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <Ban className="w-4 h-4 text-slate-400 group-hover:text-rose-600 flex-shrink-0" />
              <span>Block</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                alert("Conversation hidden from sidebar.");
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer group"
            >
              <EyeOff className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 flex-shrink-0" />
              <span>Hide conversation</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                if (confirm("Are you sure you want to delete this conversation?")) {
                  onDeleteConversation?.();
                }
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-sm font-medium transition-colors cursor-pointer group"
            >
              <Trash2 className="w-4 h-4 text-rose-500 group-hover:text-rose-700 flex-shrink-0" />
              <span>Delete conversation</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
