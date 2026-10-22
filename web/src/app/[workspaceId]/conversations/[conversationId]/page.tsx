"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { MainShell } from "../../../../components/layout/MainShell";
import { Header } from "../../../../components/layout/Header";
import { MessageList } from "../../../../components/chat/MessageList";
import { MessageInput } from "../../../../components/chat/MessageInput";
import { ShareLocationModal } from "../../../../components/modals/ShareLocationModal";
import { apiClient, ApiClientError } from "../../../../lib/api-client";
import { useSocket } from "../../../../context/SocketContext";
import { useAuth } from "../../../../context/AuthContext";
import { Conversation, Message } from "../../../../lib/types";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function ConversationChatPage() {
  const params = useParams();
  const workspaceId = params?.workspaceId as string;
  const conversationId = params?.conversationId as string;

  const { joinConversation, sendMessage, onNewMessage } = useSocket();
  const { user } = useAuth();

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [isShareLocationOpen, setIsShareLocationOpen] = useState(false);

  // Load Conversation & Messages
  const loadConversationData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [convData, messagesData] = await Promise.all([
        apiClient.getConversation(conversationId),
        apiClient.getConversationMessages(conversationId, 50),
      ]);
      setConversation(convData);
      setMessages(messagesData.messages || []);
    } catch (err: any) {
      if (err instanceof ApiClientError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({
          code: "UNKNOWN_ERROR",
          message: err.message || "Failed to load conversation",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    loadConversationData();
  }, [loadConversationData]);

  // Socket room join & real-time message stream
  useEffect(() => {
    if (!conversationId) return;

    joinConversation(conversationId);

    const unsubscribe = onNewMessage((newMsg: Message) => {
      if (newMsg.conversationId === conversationId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id || (newMsg.clientMessageId && m.clientMessageId === newMsg.clientMessageId))) {
            return prev.map((m) => (m.clientMessageId === newMsg.clientMessageId ? newMsg : m));
          }
          return [...prev, newMsg];
        });
      }
    });

    return () => {
      unsubscribe();
    };
  }, [conversationId, joinConversation, onNewMessage]);

  const otherParticipant =
    conversation?.participants?.find((p) => p.userId !== user?.id)?.user ||
    conversation?.participants?.[0]?.user;

  const title =
    conversation?.title ||
    otherParticipant?.displayName ||
    "Direct Conversation";

  const handleSendMessage = async (content: string) => {
    const clientMessageId = crypto.randomUUID();

    const res = await sendMessage({
      conversationId,
      content,
      clientMessageId,
      type: "TEXT",
    });

    if (res.success && res.message) {
      const savedMsg = res.message;
      setMessages((prev) => {
        if (prev.some((m) => m.id === savedMsg.id)) return prev;
        return [...prev, savedMsg];
      });
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      await apiClient.deleteMessage(messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err: any) {
      alert("Failed to delete message: " + err.message);
    }
  };

  return (
    <MainShell>
      {/* Permission Denied / Error State */}
      {error ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-slate-100">
            {error.code === "FORBIDDEN"
              ? "Access Denied"
              : "Unable to load conversation"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-sm leading-relaxed">
            {error.message ||
              "You are not a participant in this conversation."}
          </p>
          <Link
            href={`/${workspaceId}`}
            className="mt-6 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to workspace
          </Link>
        </div>
      ) : (
        <>
          {/* Header */}
          <Header
            title={title}
            topic={otherParticipant?.email ? `Direct chat with ${otherParticipant.email}` : undefined}
            onOpenShareLocation={() => setIsShareLocationOpen(true)}
          />

          {/* Message History */}
          <MessageList
            messages={messages}
            loading={loading}
            channelName={title}
            onDeleteMessage={handleDeleteMessage}
          />

          {/* Message Input */}
          <MessageInput
            placeholder={`Message ${title}`}
            conversationId={conversationId}
            onSendMessage={handleSendMessage}
            onOpenShareLocation={() => setIsShareLocationOpen(true)}
          />

          {/* Share Location Modal */}
          <ShareLocationModal
            isOpen={isShareLocationOpen}
            onClose={() => setIsShareLocationOpen(false)}
            conversationId={conversationId}
            onLocationShared={(msg) => {
              setMessages((prev) => [...prev, msg]);
            }}
          />
        </>
      )}
    </MainShell>
  );
}
