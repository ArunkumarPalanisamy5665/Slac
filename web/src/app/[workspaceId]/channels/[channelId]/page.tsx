"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { MainShell } from "../../../../components/layout/MainShell";
import { Header } from "../../../../components/layout/Header";
import { MessageList } from "../../../../components/chat/MessageList";
import { MessageInput } from "../../../../components/chat/MessageInput";
import { ThreadPanel } from "../../../../components/chat/ThreadPanel";
import { ShareLocationModal } from "../../../../components/modals/ShareLocationModal";
import { ChannelDetailsModal } from "../../../../components/modals/ChannelDetailsModal";
import { apiClient, ApiClientError } from "../../../../lib/api-client";
import { useSocket } from "../../../../context/SocketContext";
import { useAuth } from "../../../../context/AuthContext";
import { Channel, Message, ReadReceipt } from "../../../../lib/types";
import { ShieldAlert, ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { SharedDrawer } from "../../../../components/chat/SharedDrawer";
import { AddLinkModal } from "../../../../components/chat/AddLinkModal";
import { useHuddle } from "../../../../context/HuddleContext";

export default function ChannelChatPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const workspaceId = params?.workspaceId as string;
  const channelId = params?.channelId as string;
  const highlightMessageId = searchParams?.get("highlightMessageId");

  const { user } = useAuth();
  const {
    socket,
    joinChannel,
    leaveChannel,
    sendMessage,
    onNewMessage,
    onMessageUpdated,
    onMessageDeleted,
    onMessageReaction,
    onReconnect,
    markMessageRead,
    onChannelRead,
  } = useSocket();

  const [channel, setChannel] = useState<Channel | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [readReceipts, setReadReceipts] = useState<ReadReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [isShareLocationOpen, setIsShareLocationOpen] = useState(false);
  const [isChannelDetailsOpen, setIsChannelDetailsOpen] = useState(false);
  const [activeThreadMessage, setActiveThreadMessage] = useState<Message | null>(
    null,
  );
  const [isSharedDrawerOpen, setIsSharedDrawerOpen] = useState(false);
  const [isAddLinkModalOpen, setIsAddLinkModalOpen] = useState(false);
  const { activeHuddle, startOrJoinHuddle, expandHuddle } = useHuddle();
  const isHuddleActive = activeHuddle?.channelId === channelId;

  // Background sync for missed messages (reconnect, tab wake, window focus)
  const syncLatestMessages = useCallback(async () => {
    if (!channelId) return;
    try {
      const messagesData = await apiClient.getChannelMessages(channelId, 50);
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
  }, [channelId]);

  // Load Channel & Messages
  const loadChannelData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [channelData, messagesData] = await Promise.all([
        apiClient.getChannel(channelId),
        apiClient.getChannelMessages(channelId, 50),
      ]);
      setChannel(channelData);
      setMessages(messagesData.messages || []);
      if (messagesData.readReceipts) {
        setReadReceipts(messagesData.readReceipts);
      }

      // Auto-join public channel if workspace member is viewing it AND not removed
      if (channelData?.type === "PUBLIC" && !channelData?.isRemoved && channelData?.isMember !== false) {
        apiClient.joinChannel(channelId).catch(() => {});
      }

      // Mark channel read if there are messages
      if (messagesData.messages?.length > 0) {
        const lastMsg =
          messagesData.messages[messagesData.messages.length - 1];
        apiClient.markChannelRead(channelId, lastMsg.id).catch(() => {});
        markMessageRead({ channelId, messageId: lastMsg.id });
      }
    } catch (err: any) {
      if (err instanceof ApiClientError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({
          code: "UNKNOWN_ERROR",
          message: err.message || "Failed to load channel",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [channelId]);

  useEffect(() => {
    loadChannelData();
  }, [loadChannelData]);

  // Socket room join & real-time message stream
  useEffect(() => {
    if (!channelId) return;

    joinChannel(channelId);

    const unsubNew = onNewMessage((newMsg: Message) => {
      if (newMsg.channelId === channelId) {
        if (newMsg.authorId !== user?.id) {
          apiClient.markChannelRead(channelId, newMsg.id).catch(() => {});
          markMessageRead({ channelId, messageId: newMsg.id });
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
      if (updatedMsg.channelId === channelId) {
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

    // Real-time membership updates
    const handleMemberLeft = (data: { channelId: string; userId: string }) => {
      if (data.channelId === channelId && data.userId === user?.id) {
        setChannel((prev) => (prev ? { ...prev, isMember: false, isRemoved: true } : prev));
      }
    };

    const handleAccessRevoked = (data: { channelId: string }) => {
      if (data.channelId === channelId) {
        setChannel((prev) => (prev ? { ...prev, isMember: false, isRemoved: true } : prev));
      }
    };

    const handleMemberJoined = (data: any) => {
      const joinedUserId = data?.userId || data?.member?.userId;
      const targetChannelId = data?.channelId || data?.member?.channelId;
      if (targetChannelId === channelId && joinedUserId === user?.id) {
        setChannel((prev) => (prev ? { ...prev, isMember: true, isRemoved: false } : prev));
        loadChannelData();
      }
    };

    if (socket) {
      socket.on("channel:member_left", handleMemberLeft);
      socket.on("channel:access_revoked", handleAccessRevoked);
      socket.on("channel:member_joined", handleMemberJoined);
      socket.on("channel:member_added", handleMemberJoined);
      socket.on("channel:invited", handleMemberJoined);
    }

    // Real-time Read Receipt Stream
    const unsubRead = onChannelRead((data: any) => {
      if (data.channelId === channelId) {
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

    // Periodic gentle background poll (every 6 seconds) to prevent Safari tab suspension drift
    const pollTimer = setInterval(syncLatestMessages, 6000);

    return () => {
      unsubNew();
      unsubUpdate();
      unsubDelete();
      unsubReaction();
      unsubRead();
      unsubReconnect();
      if (socket) {
        socket.off("channel:member_left", handleMemberLeft);
        socket.off("channel:access_revoked", handleAccessRevoked);
        socket.off("channel:member_joined", handleMemberJoined);
        socket.off("channel:member_added", handleMemberJoined);
        socket.off("channel:invited", handleMemberJoined);
      }
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      clearInterval(pollTimer);
      leaveChannel(channelId);
    };
  }, [
    channelId,
    joinChannel,
    leaveChannel,
    onNewMessage,
    onMessageUpdated,
    onMessageDeleted,
    onMessageReaction,
    onReconnect,
    syncLatestMessages,
    activeThreadMessage?.id,
    socket,
    user?.id,
    loadChannelData,
  ]);

  const handleSendMessage = async (
    content: string,
    attachmentIds?: string[],
  ) => {
    const clientMessageId = crypto.randomUUID();
    const trimmed = content.trim();

    // If message includes binary attachments, use REST endpoint to ensure attachments are linked
    if (attachmentIds && attachmentIds.length > 0) {
      try {
        const savedMsg = await apiClient.sendChannelMessage(
          channelId,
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
        if (typeof err.message === "string" && err.message.toLowerCase().includes("member")) {
          await apiClient.joinChannel(channelId).catch(() => {});
          const savedMsg = await apiClient.sendChannelMessage(
            channelId,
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
        }
      }
    }

    let res = await sendMessage({
      channelId,
      content,
      clientMessageId,
      attachmentIds,
      type: "TEXT",
    });

    if (!res.success && typeof res.error === "string" && res.error.toLowerCase().includes("member")) {
      try {
        await apiClient.joinChannel(channelId);
        res = await sendMessage({
          channelId,
          content,
          clientMessageId,
          attachmentIds,
          type: "TEXT",
        });
      } catch (joinErr) {
        console.error("Auto-join retry failed:", joinErr);
      }
    }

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
    const meetId = `${Math.random().toString(36).substring(2, 5)}-${Math.random().toString(36).substring(2, 6)}-${Math.random().toString(36).substring(2, 5)}`;
    const meetUrl = `https://meet.google.com/${meetId}`;
    await handleSendMessage(`Join video meeting: ${meetUrl}`);
  };

  const handleAddLink = async (url: string, description?: string) => {
    const text = description ? `${description}: ${url}` : url;
    await handleSendMessage(text);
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
              ? "Access Restricted"
              : "Unable to load channel"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-sm leading-relaxed">
            {error.message ||
              "This channel is private or you do not have permission to view its contents."}
          </p>
          <Link
            href={`/${workspaceId}`}
            className="mt-6 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to workspace
          </Link>
        </div>
      ) : (
        <div className="flex-1 flex flex-row min-w-0 h-full overflow-hidden">
          {/* Main Chat Stream */}
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            {/* Header */}
            <Header
              title={channel?.name || "Loading..."}
              topic={channel?.topic}
              isPrivate={channel?.type === "PRIVATE"}
              onOpenShareLocation={() => setIsShareLocationOpen(true)}
              onOpenChannelDetails={() => setIsChannelDetailsOpen(true)}
              partnerName={`#${channel?.name || "channel"}`}
              onStartCall={() => {
                if (isHuddleActive) {
                  expandHuddle();
                } else {
                  startOrJoinHuddle(channelId, workspaceId, `#${channel?.name || "channel"}`);
                }
              }}
              onSendMeetLink={handleSendMeetLink}
              onStartHuddle={() => {
                if (isHuddleActive) {
                  expandHuddle();
                } else {
                  startOrJoinHuddle(channelId, workspaceId, `#${channel?.name || "channel"}`);
                }
              }}
              isHuddleActive={isHuddleActive}
              onToggleSharedDrawer={() => setIsSharedDrawerOpen((prev) => !prev)}
              isSharedDrawerOpen={isSharedDrawerOpen}
            />

            {/* Message History */}
            <MessageList
              messages={messages}
              readReceipts={readReceipts}
              loading={loading}
              channelName={channel?.name}
              isPrivate={channel?.type === "PRIVATE"}
              topic={channel?.topic}
              highlightMessageId={highlightMessageId}
              onDeleteMessage={handleDeleteMessage}
              onReactionToggle={handleReactionToggle}
              onOpenThread={(msg) => setActiveThreadMessage(msg)}
              onEditMessage={handleEditMessage}
            />

            {/* Message Input or Removed from channel notice */}
            {channel?.isRemoved || channel?.isMember === false ? (
              <div className="p-4 mx-4 sm:mx-6 mb-4 rounded-2xl bg-gradient-to-r from-rose-50 via-pink-50 to-rose-50 dark:from-rose-950/40 dark:via-slate-900 dark:to-rose-950/30 border border-rose-200 dark:border-rose-900/60 shadow-xs flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center flex-shrink-0 shadow-2xs">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                      You were removed from #{channel?.name || "this channel"}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      You can view previous messages, but cannot send new messages unless a member adds you back.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <MessageInput
                placeholder={
                  channel?.isLocked
                    ? "This channel is locked. Only admins can post."
                    : channel?.isArchived
                    ? "This channel is archived. Posting is disabled."
                    : `Message #${channel?.name || "channel"}`
                }
                channelId={channelId}
                onSendMessage={handleSendMessage}
                onOpenShareLocation={() => setIsShareLocationOpen(true)}
              />
            )}
          </div>

          {/* Thread Panel Drawer */}
          {activeThreadMessage && (
            <ThreadPanel
              parentMessage={activeThreadMessage}
              channelId={channelId}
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
            channelId={channelId}
            onLocationShared={(msg) => {
              setMessages((prev) => [...prev, msg]);
            }}
          />

          {/* Channel Details & Member Management Modal */}
          {channel && (
            <ChannelDetailsModal
              isOpen={isChannelDetailsOpen}
              onClose={() => setIsChannelDetailsOpen(false)}
              channel={channel}
              onChannelUpdated={(updated) => setChannel(updated)}
            />
          )}

          {/* Shared Resources Drawer (Files & Links) */}
          <SharedDrawer
            isOpen={isSharedDrawerOpen}
            onClose={() => setIsSharedDrawerOpen(false)}
            messages={messages}
            title={`#${channel?.name || "channel"}`}
            onOpenAddLink={() => setIsAddLinkModalOpen(true)}
          />

          {/* Add Link Modal */}
          <AddLinkModal
            isOpen={isAddLinkModalOpen}
            onClose={() => setIsAddLinkModalOpen(false)}
            onAddLink={handleAddLink}
          />
        </div>
      )}
    </MainShell>
  );
}
