"use client";

import React from "react";
import { Message } from "../../lib/types";
import { Avatar } from "../ui/Avatar";
import { formatTime } from "../../lib/utils";
import { useAuth } from "../../context/AuthContext";
import { apiClient } from "../../lib/api-client";
import { MapPin, Trash2 } from "lucide-react";

interface MessageItemProps {
  message: Message;
  onDeleteMessage?: (messageId: string) => void;
  onReactionToggle?: (messageId: string, emoji: string) => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  onDeleteMessage,
  onReactionToggle,
}) => {
  const { user } = useAuth();
  const isAuthor = user?.id === message.authorId;

  const handleAddQuickReaction = (emoji: string) => {
    if (onReactionToggle) {
      onReactionToggle(message.id, emoji);
    } else {
      apiClient.addReaction(message.id, emoji).catch(console.error);
    }
  };

  return (
    <div className="group relative flex items-start gap-3 px-6 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
      {/* Avatar */}
      <Avatar
        name={message.author?.displayName || "Unknown User"}
        src={message.author?.avatarUrl}
        size="md"
        className="mt-0.5"
      />

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
            {message.author?.displayName || "Team Member"}
          </span>
          <span className="text-[11px] text-slate-400">
            {formatTime(message.createdAt)}
          </span>
        </div>

        {/* Message Text */}
        <p className="text-sm text-slate-800 dark:text-slate-200 mt-1 whitespace-pre-wrap leading-relaxed">
          {message.content}
        </p>

        {/* Location Share Bubble */}
        {message.locationShare && (
          <div className="mt-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 max-w-sm flex items-start gap-3">
            <div className="p-2 rounded-lg bg-emerald-600 text-white flex-shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-100 truncate">
                {message.locationShare.label || "Shared Location"}
              </h4>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-mono mt-0.5">
                Lat: {message.locationShare.latitude.toFixed(4)}, Long:{" "}
                {message.locationShare.longitude.toFixed(4)}
              </p>
              <a
                href={`https://maps.google.com/?q=${message.locationShare.latitude},${message.locationShare.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-block mt-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 underline"
              >
                Open in Maps ↗
              </a>
            </div>
          </div>
        )}

        {/* Reactions List */}
        {message.reactions && message.reactions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {message.reactions.map((r, i) => (
              <button
                key={i}
                onClick={() => handleAddQuickReaction(r.emoji)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 transition-colors cursor-pointer"
              >
                <span>{r.emoji}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Hover Action Bar */}
      <div className="absolute right-6 -top-3 hidden group-hover:flex items-center gap-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-md px-1 py-0.5 z-10">
        <button
          onClick={() => handleAddQuickReaction("👍")}
          className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-xs transition-colors"
          title="React with 👍"
        >
          👍
        </button>
        <button
          onClick={() => handleAddQuickReaction("❤️")}
          className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-xs transition-colors"
          title="React with ❤️"
        >
          ❤️
        </button>
        <button
          onClick={() => handleAddQuickReaction("🚀")}
          className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-xs transition-colors"
          title="React with 🚀"
        >
          🚀
        </button>

        {isAuthor && onDeleteMessage && (
          <button
            onClick={() => onDeleteMessage(message.id)}
            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded transition-colors"
            title="Delete message"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
