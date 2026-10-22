"use client";

import React, { useEffect, useRef } from "react";
import { Message } from "../../lib/types";
import { MessageItem } from "./MessageItem";
import { formatDateLabel } from "../../lib/utils";
import { EmptyChannelState } from "./EmptyChannelState";

interface MessageListProps {
  messages: Message[];
  loading?: boolean;
  channelName?: string;
  isPrivate?: boolean;
  topic?: string | null;
  onDeleteMessage?: (messageId: string) => void;
  onReactionToggle?: (messageId: string, emoji: string) => void;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  loading = false,
  channelName = "general",
  isPrivate = false,
  topic,
  onDeleteMessage,
  onReactionToggle,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (loading && messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-400">
        <div className="flex flex-col items-center gap-2">
          <div className="w-6 h-6 border-2 border-[#4A154B] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium">Loading messages...</p>
        </div>
      </div>
    );
  }

  const enrichedMessages = messages.map((msg, index) => {
    const dateLabel = formatDateLabel(msg.createdAt);
    const prevDateLabel =
      index > 0 ? formatDateLabel(messages[index - 1].createdAt) : null;
    const showSeparator = dateLabel !== prevDateLabel;
    return {
      msg,
      dateLabel,
      showSeparator,
    };
  });

  return (
    <div className="flex-1 overflow-y-auto py-4 space-y-1">
      {/* Channel intro banner at the top */}
      <EmptyChannelState
        name={channelName}
        isPrivate={isPrivate}
        topic={topic}
      />

      {enrichedMessages.map(({ msg, dateLabel, showSeparator }) => (
        <React.Fragment key={msg.id}>
          {showSeparator && (
            <div className="relative my-4 flex items-center justify-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <span className="relative z-10 px-3 py-0.5 text-[11px] font-bold text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-full shadow-xs">
                {dateLabel}
              </span>
            </div>
          )}

          <MessageItem
            message={msg}
            onDeleteMessage={onDeleteMessage}
            onReactionToggle={onReactionToggle}
          />
        </React.Fragment>
      ))}

      <div ref={bottomRef} />
    </div>
  );
};
