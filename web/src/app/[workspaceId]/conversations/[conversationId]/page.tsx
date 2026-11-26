"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { MainShell } from "../../../../components/layout/MainShell";
import { Header } from "../../../../components/layout/Header";
import { MessageList } from "../../../../components/chat/MessageList";
import { MessageInput } from "../../../../components/chat/MessageInput";
import { ThreadPanel } from "../../../../components/chat/ThreadPanel";
import { ShareLocationModal } from "../../../../components/modals/ShareLocationModal";
import { SharedDrawer } from "../../../../components/chat/SharedDrawer";
import { CallModal } from "../../../../components/chat/CallModal";
import { HuddleBar } from "../../../../components/chat/HuddleBar";
import { AddLinkModal } from "../../../../components/chat/AddLinkModal";
import { NewDirectMessageModal } from "../../../../components/modals/NewDirectMessageModal";
import { apiClient, ApiClientError } from "../../../../lib/api-client";
import { useSocket } from "../../../../context/SocketContext";
import { useAuth } from "../../../../context/AuthContext";
import { useWorkspace } from "../../../../context/WorkspaceContext";
import { Conversation, Message, ReadReceipt } from "../../../../lib/types";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function ConversationChatPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const workspaceId = params?.workspaceId as string;
  const conversationId = params?.conversationId as string;
  const highlightMessageId = searchParams?.get("highlightMessageId");
  const { currentWorkspace, members } = useWorkspace();

  const {
    joinConversation,
    leaveConversation,
    sendMessage,
    onNewMessage,
    onMessageUpdated,
    onMessageDeleted,
    onMessageReaction,
    onReconnect,
    userStatuses,
    markMessageRead,
    onConversationRead,
  } = useSocket();
  const { user } = useAuth();

  const router = useRouter();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [readReceipts, setReadReceipts] = useState<ReadReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [isShareLocationOpen, setIsShareLocationOpen] = useState(false);
  const [activeThreadMessage, setActiveThreadMessage] = useState<Message | null>(
    null,
  );

  // Modern Chat Concepts State
  const [isSharedDrawerOpen, setIsSharedDrawerOpen] = useState(false);
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [isCallVideoDefault, setIsCallVideoDefault] = useState(false);
  const [isHuddleActive, setIsHuddleActive] = useState(false);
  const [isAddLinkModalOpen, setIsAddLinkModalOpen] = useState(false);
  const [isNewDMOpen, setIsNewDMOpen] = useState(false);
  const [isHistoryOn, setIsHistoryOn] = useState(true);

  // Background sync for missed direct messages (reconnect, tab wake, window focus)
  const syncLatestMessages = useCallback(async () => {
    if (!conversationId) return;
    try {
      const messagesData = await apiClient.getConversationMessages(conversationId, 50);
      if (messagesData?.messages) {
        setMessages((prev) => {
          const map = new Map(prev.map((m) => [m.id, m]));
          let changed = false;
          for (const msg of messagesData.messages) {
            const existing = map.get(msg.id);
            if (!existing) {
              map.set(msg.id, msg);
              changed = true;
            } else if (
              existing._count?.replies !== msg._count?.replies ||
              existing.content !== msg.content ||
              existing.updatedAt !== msg.updatedAt ||
              JSON.stringify(existing.reactions) !== JSON.stringify(msg.reactions)
            ) {
              map.set(msg.id, { ...existing, ...msg });
              changed = true;
            }
          }
          if (!changed) return prev;
          return Array.from(map.values()).sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
          );
        });
      }
    } catch {}
  }, [conversationId]);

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
      if (messagesData.readReceipts) {
        setReadReceipts(messagesData.readReceipts);
      }

      // Mark conversation read if messages exist
      if (messagesData.messages?.length > 0) {
        const lastMsg =
          messagesData.messages[messagesData.messages.length - 1];
        apiClient
          .markConversationRead(conversationId, lastMsg.id)
          .catch(() => {});
        markMessageRead({ conversationId, messageId: lastMsg.id });
      }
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

    const unsubNew = onNewMessage((newMsg: Message) => {
      if (newMsg.conversationId === conversationId) {
        if (newMsg.authorId !== user?.id) {
          apiClient.markConversationRead(conversationId, newMsg.id).catch(() => {});
          markMessageRead({ conversationId, messageId: newMsg.id });
        }
        setMessages((prev) => {
          // Check if message already exists in state
          const alreadyExists = prev.some(
            (m) =>
              m.id === newMsg.id ||
              (newMsg.clientMessageId && m.clientMessageId === newMsg.clientMessageId),
          );

          if (alreadyExists) {
            return prev.map((m) =>
              m.id === newMsg.id || (newMsg.clientMessageId && m.clientMessageId === newMsg.clientMessageId)
                ? newMsg
                : m,
            );
          }

          // If this is a reply to another message, increment the parent message's replies count once
          if (newMsg.replyToId) {
            const updated = prev.map((m) =>
              m.id === newMsg.replyToId
                ? {
                    ...m,
                    _count: {
                      ...m._count,
                      replies: (m._count?.replies || 0) + 1,
                    },
                  }
                : m,
            );
            return [...updated, newMsg];
          }

          return [...prev, newMsg];
        });
      }
    });

    const unsubUpdate = onMessageUpdated((updatedMsg: Message) => {
      if (updatedMsg.conversationId === conversationId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === updatedMsg.id ? updatedMsg : m)),
        );
        if (activeThreadMessage?.id === updatedMsg.id) {
          setActiveThreadMessage(updatedMsg);
        }
      }
    });

    const unsubDelete = onMessageDeleted((deletedId: string) => {
      setMessages((prev) => prev.filter((m) => m.id !== deletedId));
      if (activeThreadMessage?.id === deletedId) {
        setActiveThreadMessage(null);
      }
    });

    const unsubReaction = onMessageReaction((data) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== data.messageId) return m;
          const reactions = m.reactions || [];
          if (data.action === "ADDED") {
            const exists = reactions.some((r) => r.emoji === data.emoji && r.userId === data.userId);
            if (exists) return m;
            return {
              ...m,
              reactions: [
                ...reactions,
                {
                  id: crypto.randomUUID(),
                  messageId: data.messageId,
                  userId: data.userId,
                  emoji: data.emoji,
                  createdAt: new Date().toISOString(),
                },
              ],
            };
          } else if (data.action === "REMOVED") {
            return {
              ...m,
              reactions: reactions.filter(
                (r) => !(r.emoji === data.emoji && (r.userId === data.userId || !r.userId))
              ),
            };
          }
          return m;
        })
      );
    });

    // Real-time Read Receipt Stream
    const unsubRead = onConversationRead((data: any) => {
      if (data.conversationId === conversationId) {
        setReadReceipts((prev) => {
          const filtered = prev.filter((r) => r.userId !== data.userId);
          return [...filtered, data];
        });
      }
    });

    // Auto-sync on reconnect
    const unsubReconnect = onReconnect(() => {
      syncLatestMessages();
    });

    // Auto-sync on window focus / tab wake
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        syncLatestMessages();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    // Periodic gentle background poll (every 6 seconds) to prevent tab sleep drift
    const pollTimer = setInterval(syncLatestMessages, 6000);

    return () => {
      unsubNew();
      unsubUpdate();
      unsubDelete();
      unsubReaction();
      unsubRead();
      unsubReconnect();
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      clearInterval(pollTimer);
      leaveConversation(conversationId);
    };
  }, [
    conversationId,
    joinConversation,
    leaveConversation,
    onNewMessage,
    onMessageUpdated,
    onMessageDeleted,
    onMessageReaction,
    onReconnect,
    syncLatestMessages,
    activeThreadMessage?.id,
  ]);

  const otherParticipant: any = useMemo(() => {
    if (!conversation?.participants || conversation.participants.length === 0) return null;
    if (user?.id) {
      const match = conversation.participants.find((p: any) => {
        const uid = p.user?.id || p.userId;
        return uid && uid !== user.id;
      });
      if (match) return match;
    }
    if (user?.email) {
      const match = conversation.participants.find((p: any) => {
        const uemail = p.user?.email || p.email;
        return uemail && uemail !== user.email;
      });
      if (match) return match;
    }
    const fallback = conversation.participants.find((p: any) => (p.user?.id || p.userId) !== user?.id);
    return fallback || conversation.participants[0];
  }, [conversation?.participants, user?.id, user?.email]);

  const otherUser = otherParticipant?.user || otherParticipant;
  const otherUserId = otherUser?.id || otherParticipant?.userId;
  const statusInfo = otherUserId ? userStatuses[otherUserId] : undefined;
  const liveStatusText =
    statusInfo?.statusText !== undefined
      ? statusInfo.statusText
      : otherUser?.statusText || otherParticipant?.statusText;

  const matchedMember = members?.find((m: any) => (m.userId || m.user?.id) === otherUserId);
  const isPresenceHidden =
    statusInfo?.showOnlinePresence === false ||
    otherUser?.privacySetting?.showOnlinePresence === false ||
    otherParticipant?.privacySetting?.showOnlinePresence === false ||
    (matchedMember as any)?.user?.privacySetting?.showOnlinePresence === false;

  const livePresence = (isPresenceHidden
    ? "OFFLINE"
    : (statusInfo?.presence || otherUser?.presence || "ONLINE")) as
    | "ONLINE"
    | "AWAY"
    | "DND"
    | "OFFLINE";

  const liveAvatarUrl = (statusInfo as any)?.avatarUrl || otherUser?.avatarUrl;

  const isDirect = !conversation?.type || conversation?.type === "DIRECT";
  const title = isDirect
    ? (otherUser?.displayName || otherUser?.email?.split("@")[0] || "Direct Conversation")
    : (conversation?.name || (conversation as any)?.title || otherUser?.displayName || "Group Conversation");

  const displayTitle = liveStatusText
    ? `${liveStatusText.slice(0, 2)} ${title}`
    : title;

  const handleSendMessage = async (
    content: string,
    attachmentIds?: string[],
  ) => {
    const clientMessageId = crypto.randomUUID();
    const trimmed = content.trim();

    // If message includes binary attachments, use REST endpoint to ensure attachments are linked
    if (attachmentIds && attachmentIds.length > 0) {
      try {
        const savedMsg = await apiClient.sendConversationMessage(
          conversationId,
          trimmed || "Shared an attachment",
          clientMessageId,
          undefined,
          attachmentIds,
        );
        if (savedMsg) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === savedMsg.id)) return prev;
            return [...prev, savedMsg];
          });
        }
        return;
      } catch (err: any) {
        console.error("Failed to send conversation attachment via REST:", err);
      }
    }

    const res = await sendMessage({
      conversationId,
      content,
      clientMessageId,
      attachmentIds,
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

  const handleEditMessage = async (messageId: string, newContent: string) => {
    const updated = await apiClient.editMessage(messageId, newContent);
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, ...updated, isEdited: true } : m)),
    );
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      await apiClient.deleteMessage(messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      if (activeThreadMessage?.id === messageId) {
        setActiveThreadMessage(null);
      }
    } catch (err: any) {
      alert("Failed to delete message: " + err.message);
    }
  };

  const handleReactionToggle = async (messageId: string, emoji: string) => {
    const currentUserId = user?.id || "";
    const targetMsg = messages.find((m) => m.id === messageId);
    const existingReactions = targetMsg?.reactions || [];

    // Check if current user already reacted with this emoji
    const alreadyReacted = existingReactions.some(
      (r) => r.emoji === emoji && (r.userId === currentUserId || (!r.userId && targetMsg?.authorId === currentUserId))
    );

    try {
      if (alreadyReacted) {
        // Toggle OFF: remove reaction optimistically
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== messageId) return m;
            return {
              ...m,
              reactions: (m.reactions || []).filter(
                (r) => !(r.emoji === emoji && (r.userId === currentUserId || !r.userId))
              ),
            };
          })
        );
        await apiClient.removeReaction(messageId, emoji);
      } else {
        // Toggle ON: add reaction optimistically
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== messageId) return m;
            const reactions = m.reactions || [];
            // Prevent duplicate emoji in state
            if (reactions.some((r) => r.emoji === emoji && r.userId === currentUserId)) {
              return m;
            }
            return {
              ...m,
              reactions: [
                ...reactions,
                {
                  id: crypto.randomUUID(),
                  messageId,
                  userId: currentUserId,
                  emoji,
                  createdAt: new Date().toISOString(),
                },
              ],
            };
          })
        );
        await apiClient.addReaction(messageId, emoji);
      }
    } catch (err: any) {
      console.error("Failed to toggle reaction:", err);
      syncLatestMessages();
    }
  };

  const handleSendMeetLink = async () => {
    const meetId = Math.random().toString(36).substring(2, 6) + "-" + Math.random().toString(36).substring(2, 6);
    const meetUrl = `https://meet.google.com/slac-${meetId}`;
    await handleSendMessage(`📹 Join Video Meeting: ${meetUrl}`);
  };

  const handleAddLink = async (url: string, title?: string) => {
    await handleSendMessage(title ? `🔗 ${title}: ${url}` : url);
  };

  const handleDeleteConversation = async () => {
    try {
      await apiClient.deleteConversation(conversationId);
      router.push(currentWorkspace ? `/${currentWorkspace.id}` : "/");
    } catch {
      router.push(currentWorkspace ? `/${currentWorkspace.id}` : "/");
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
            {error.code === "FORBIDDEN" || error.code === "NOT_FOUND"
              ? "Conversation Restricted"
              : "Unable to load conversation"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-sm leading-relaxed">
            {error.message ||
              "You are not a member of this conversation or it has been closed."}
          </p>
          <Link
            href={currentWorkspace ? `/${currentWorkspace.id}` : "/"}
            className="mt-6 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to workspace
          </Link>
        </div>
      ) : (
        <div className="flex-1 flex flex-row min-w-0 h-full overflow-hidden">
          {/* Main Chat Stream */}
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            {/* Header with full Modern Chat Concepts */}
            <Header
              title={displayTitle}
              topic={
                conversation?.type === "DIRECT"
                  ? liveStatusText || `Direct message with ${title}`
                  : `${conversation?.participants?.length || 0} participants`
              }
              isPrivate={true}
              onOpenShareLocation={() => setIsShareLocationOpen(true)}
              // Modern Chat Concepts props
              isDirectConversation={conversation?.type === "DIRECT" || !conversation?.type}
              partnerName={title}
              partnerAvatar={liveAvatarUrl}
              partnerStatus={livePresence}
              isHistoryOn={isHistoryOn}
              onToggleHistory={() => setIsHistoryOn((prev) => !prev)}
              onStartCall={(isVideo = false) => {
                setIsCallVideoDefault(Boolean(isVideo));
                setIsCallModalOpen(true);
              }}
              onSendMeetLink={handleSendMeetLink}
              onStartHuddle={() => setIsHuddleActive((prev) => !prev)}
              isHuddleActive={isHuddleActive}
              onToggleSharedDrawer={() => setIsSharedDrawerOpen((prev) => !prev)}
              isSharedDrawerOpen={isSharedDrawerOpen}
              onStartNewChat={() => setIsNewDMOpen(true)}
              onDeleteConversation={handleDeleteConversation}
            />

            {/* Live Audio Huddle Bar (when active) */}
            {isHuddleActive && (
              <HuddleBar
                partnerName={title}
                onLeave={() => setIsHuddleActive(false)}
              />
            )}

            {/* Message History */}
            <MessageList
              messages={messages}
              readReceipts={readReceipts}
              loading={loading}
              channelName={title}
              isPrivate={true}
              topic={otherParticipant?.statusText || undefined}
              highlightMessageId={highlightMessageId}
              onDeleteMessage={handleDeleteMessage}
              onReactionToggle={handleReactionToggle}
              onOpenThread={(msg) => setActiveThreadMessage(msg)}
              onEditMessage={handleEditMessage}
              onStartCall={(isVideo = false) => {
                setIsCallVideoDefault(Boolean(isVideo));
                setIsCallModalOpen(true);
              }}
            />

            {/* Message Input with History Indicator */}
            <MessageInput
              placeholder={isHistoryOn ? "History is on" : "History is off (messages deleted in 24 hours)"}
              conversationId={conversationId}
              partnerStatus={liveStatusText}
              onSendMessage={handleSendMessage}
              onOpenShareLocation={() => setIsShareLocationOpen(true)}
            />
          </div>

          {/* Shared Resources Drawer (Files & Links) */}
          <SharedDrawer
            isOpen={isSharedDrawerOpen}
            onClose={() => setIsSharedDrawerOpen(false)}
            messages={messages}
            title={title}
            onOpenAddLink={() => setIsAddLinkModalOpen(true)}
          />

          {/* Thread Panel Drawer */}
          {activeThreadMessage && (
            <ThreadPanel
              parentMessage={activeThreadMessage}
              conversationId={conversationId}
              onClose={() => setActiveThreadMessage(null)}
              onReplyAdded={(reply) => {
                setMessages((prev) => {
                  if (prev.some((m) => m.id === reply.id)) return prev;
                  const updated = prev.map((m) =>
                    m.id === reply.replyToId
                      ? {
                          ...m,
                          _count: {
                            ...m._count,
                            replies: (m._count?.replies || 0) + 1,
                          },
                        }
                      : m,
                  );
                  return [...updated, reply];
                });
              }}
            />
          )}

          {/* Share Location Modal */}
          <ShareLocationModal
            isOpen={isShareLocationOpen}
            onClose={() => setIsShareLocationOpen(false)}
            conversationId={conversationId}
            onLocationShared={(msg) => {
              setMessages((prev) => [...prev, msg]);
            }}
          />

          {/* Voice/Video Call Modal */}
          <CallModal
            isOpen={isCallModalOpen}
            onClose={() => setIsCallModalOpen(false)}
            targetUserId={otherUserId}
            partnerName={title}
            partnerAvatar={liveAvatarUrl}
            conversationId={conversationId}
            isVideoDefault={isCallVideoDefault}
          />

          {/* Add Link Modal */}
          <AddLinkModal
            isOpen={isAddLinkModalOpen}
            onClose={() => setIsAddLinkModalOpen(false)}
            onAddLink={handleAddLink}
          />

          {/* Start New Chat / Add People Modal */}
          <NewDirectMessageModal
            isOpen={isNewDMOpen}
            onClose={() => setIsNewDMOpen(false)}
          />
        </div>
      )}
    </MainShell>
  );
}
