"use client";

import React, { useEffect, useRef, useMemo } from "react";
import { Message, ReadReceipt } from "../../lib/types";
import { MessageItem } from "./MessageItem";
import { formatDateLabel } from "../../lib/utils";
import { EmptyChannelState } from "./EmptyChannelState";
import { useAuth } from "../../context/AuthContext";

interface MessageListProps {
  messages: Message[];
  loading?: boolean;
  channelName?: string;
  isPrivate?: boolean;
  topic?: string | null;
  highlightMessageId?: string | null;
  readReceipts?: ReadReceipt[];
  onDeleteMessage?: (messageId: string) => void;
  onReactionToggle?: (messageId: string, emoji: string) => void;
  onOpenThread?: (message: Message) => void;
  onEditMessage?: (messageId: string, content: string) => void;
  onStartCall?: (isVideo?: boolean) => void;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  loading = false,
  channelName = "general",
  isPrivate = false,
  topic,
  highlightMessageId,
  readReceipts,
  onDeleteMessage,
  onReactionToggle,
  onOpenThread,
  onEditMessage,
  onStartCall,
}) => {
  const { user } = useAuth();
  const bottomRef = useRef<HTMLDivElement>(null);
  const highlightedRef = useRef<string | null>(null);

  useEffect(() => {
    if (highlightMessageId) {
      const targetEl = document.getElementById(`message-${highlightMessageId}`);
      if (targetEl) {
        highlightedRef.current = highlightMessageId;
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        targetEl.classList.add(
          "ring-2",
          "ring-amber-400",
          "bg-amber-100/70",
          "dark:bg-amber-950/50",
          "transition-all",
          "duration-500",
        );
        const timer = setTimeout(() => {
          targetEl.classList.remove(
            "ring-2",
            "ring-amber-400",
            "bg-amber-100/70",
            "dark:bg-amber-950/50",
          );
        }, 3000);
        return () => clearTimeout(timer);
      }
    }

    // Default scroll to bottom if not targeting a highlighted message
    if (!highlightMessageId) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, highlightMessageId]);

  // Compute replies count dynamically from replies present in messages state
  const repliesCountMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const m of messages) {
      if (m.replyToId) {
        map.set(m.replyToId, (map.get(m.replyToId) || 0) + 1);
      }
    }
    return map;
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

  // Only display root messages in the main feed; thread replies belong inside their respective thread drawers
  const rootMessages = messages.filter((m) => !m.replyToId);

  const enrichedMessages = rootMessages.map((msg, index, arr) => {
    const dateLabel = formatDateLabel(msg.createdAt);
    const prevDateLabel =
      index > 0 ? formatDateLabel(arr[index - 1].createdAt) : null;
    const showSeparator = dateLabel !== prevDateLabel;

    // Use actual count of replies in memory if available, otherwise fallback to server _count
    const actualCount = repliesCountMap.get(msg.id);
    const resolvedMsg =
      actualCount !== undefined
        ? {
            ...msg,
            _count: {
              ...msg._count,
              replies: actualCount,
            },
          }
        : msg;

    return {
      msg: resolvedMsg,
      dateLabel,
      showSeparator,
    };
  });

  // Calculate which message should display the read receipt profile icon for each reader
  const readersByMessageId = useMemo(() => {
    if (!readReceipts || readReceipts.length === 0 || !messages || messages.length === 0) {
      return {};
    }

    const map: Record<
      string,
      Array<{ id: string; displayName: string; avatarUrl?: string | null }>
    > = {};

    // Group receipts by reader user, keeping the latest one
    const latestReceiptByUser = new Map<string, (typeof readReceipts)[0]>();
    for (const r of readReceipts) {
      if (user?.id && r.userId === user.id) continue; // Don't show myself as reader
      const existing = latestReceiptByUser.get(r.userId);
      if (!existing || new Date(r.lastReadAt || 0) > new Date(existing.lastReadAt || 0)) {
        latestReceiptByUser.set(r.userId, r);
      }
    }

    for (const [readerId, receipt] of latestReceiptByUser.entries()) {
      // Find the message that this receipt refers to
      // Priority 1: exact lastReadMessageId match
      let targetMessage = messages.find((m) => m.id === receipt.lastReadMessageId);

      // Priority 2: latest message sent by current user that was created on or before lastReadAt
      if (!targetMessage && receipt.lastReadAt) {
        const readTime = new Date(receipt.lastReadAt).getTime();
        for (let i = messages.length - 1; i >= 0; i--) {
          const m = messages[i];
          if (m.authorId === user?.id && new Date(m.createdAt).getTime() <= readTime) {
            targetMessage = m;
            break;
          }
        }
      }

      // Display the read indicator on messages sent by current user
      if (targetMessage && targetMessage.authorId === user?.id) {
        if (!map[targetMessage.id]) {
          map[targetMessage.id] = [];
        }
        map[targetMessage.id].push({
          id: readerId,
          displayName: receipt.user?.displayName || "Member",
          avatarUrl: receipt.user?.avatarUrl,
        });
      }
    }

    return map;
  }, [readReceipts, messages, user?.id]);

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden py-4 space-y-1 min-w-0 max-w-full">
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
            readers={readersByMessageId[msg.id]}
            onDeleteMessage={onDeleteMessage}
            onReactionToggle={onReactionToggle}
            onOpenThread={onOpenThread}
            onEditMessage={onEditMessage}
            onStartCall={onStartCall}
          />
        </React.Fragment>
      ))}

      <div ref={bottomRef} />
    </div>
  );
};
