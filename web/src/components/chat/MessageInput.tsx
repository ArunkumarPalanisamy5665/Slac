"use client";

import React, { useState, useRef } from "react";
import { Send, MapPin, Smile } from "lucide-react";
import { useSocket } from "../../context/SocketContext";

interface MessageInputProps {
  placeholder?: string;
  channelId?: string;
  conversationId?: string;
  onSendMessage: (content: string) => Promise<void>;
  onOpenShareLocation?: () => void;
}

export const MessageInput: React.FC<MessageInputProps> = ({
  placeholder = "Send a message...",
  channelId,
  conversationId,
  onSendMessage,
  onOpenShareLocation,
}) => {
  const [content, setContent] = useState("");
  const [isSending, setIsSending] = useState(false);
  const { sendTyping, typingUsers } = useSocket();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Filter typing users for this room
  const activeTypers = typingUsers.filter((u) => {
    if (channelId) return u.channelId === channelId;
    if (conversationId) return u.conversationId === conversationId;
    return false;
  });

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setContent(e.target.value);
    sendTyping({ channelId, conversationId });
  };

  const handleSend = async () => {
    const trimmed = content.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    try {
      await onSendMessage(trimmed);
      setContent("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex-shrink-0">
      {/* Typing indicator */}
      <div className="h-4 mb-1 text-[11px] text-slate-500 font-medium flex items-center gap-1.5">
        {activeTypers.length > 0 && (
          <span className="flex items-center gap-1 text-slate-500 italic">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-400 animate-ping" />
            {activeTypers.map((t) => t.displayName).join(", ")} is typing...
          </span>
        )}
      </div>

      {/* Input container */}
      <div className="border border-slate-300 dark:border-slate-700 rounded-xl focus-within:border-[#4A154B] focus-within:ring-1 focus-within:ring-[#4A154B] bg-white dark:bg-slate-950 transition-all shadow-xs">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          className="w-full px-4 pt-3 pb-2 text-sm text-slate-900 dark:text-slate-100 bg-transparent resize-none focus:outline-none max-h-32 min-h-[44px]"
        />

        {/* Toolbar */}
        <div className="px-3 pb-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-850 pt-2">
          <div className="flex items-center gap-1 text-slate-400">
            {onOpenShareLocation && (
              <button
                type="button"
                onClick={onOpenShareLocation}
                className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-emerald-600 transition-colors cursor-pointer"
                title="Share live location"
              >
                <MapPin className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setContent((prev) => prev + " 🙂")}
              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-amber-500 transition-colors cursor-pointer"
              title="Add emoji"
            >
              <Smile className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleSend}
            disabled={!content.trim() || isSending}
            className="p-1.5 rounded-lg bg-[#4A154B] hover:bg-[#611F69] text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs cursor-pointer"
            title="Send message (Enter)"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
