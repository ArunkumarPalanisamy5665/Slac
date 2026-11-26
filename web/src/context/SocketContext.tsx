"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { Socket } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { apiClient } from "../lib/api-client";
import { getSocket, disconnectSocket } from "../lib/socket";
import { Message } from "../lib/types";

interface TypingUser {
  userId: string;
  displayName: string;
  channelId?: string;
  conversationId?: string;
  expiresAt: number;
}

export interface IncomingCallData {
  callId?: string;
  channelName?: string;
  callType?: "AUDIO" | "VIDEO";
  callerId: string;
  callerName: string;
  callerAvatar?: string;
  conversationId?: string;
  channelId?: string;
  isVideo: boolean;
  offer?: any;
}

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  typingUsers: TypingUser[];
  joinChannel: (channelId: string) => Promise<boolean>;
  leaveChannel: (channelId: string) => void;
  joinConversation: (conversationId: string) => Promise<boolean>;
  leaveConversation: (conversationId: string) => void;
  sendMessage: (payload: {
    channelId?: string;
    conversationId?: string;
    content: string;
    clientMessageId: string;
    type?: string;
    replyToId?: string;
    attachmentIds?: string[];
    location?: { latitude: number; longitude: number; label?: string };
  }) => Promise<{ success: boolean; message?: Message; error?: string }>;
  sendTyping: (params: { channelId?: string; conversationId?: string }) => void;
  onNewMessage: (callback: (msg: Message) => void) => () => void;
  onMessageUpdated: (callback: (msg: Message) => void) => () => void;
  onMessageDeleted: (callback: (messageId: string) => void) => () => void;
  onMessageReaction: (callback: (data: { messageId: string; userId: string; emoji: string; action: "ADDED" | "REMOVED" }) => void) => () => void;
  onReconnect: (callback: () => void) => () => void;
  userStatuses: Record<string, { statusText?: string; presence?: "ONLINE" | "AWAY" | "DND" | "OFFLINE"; expiresAt?: string; avatarUrl?: string; displayName?: string; showOnlinePresence?: boolean }>;
  updateUserStatus: (statusText?: string, presence?: "ONLINE" | "AWAY" | "DND" | "OFFLINE", durationMinutes?: number) => Promise<void>;
  setPresence: (presence: "ONLINE" | "AWAY" | "DND" | "OFFLINE") => void;
  // WebRTC Audio/Video Call Methods
  incomingCall: IncomingCallData | null;
  clearIncomingCall: () => void;
  initiateCall: (data: { targetUserId: string; conversationId?: string; channelId?: string; isVideo?: boolean; offer: any }) => void;
  answerCall: (data: { callerId: string; conversationId?: string; answer: any }) => void;
  sendIceCandidate: (data: { targetUserId: string; candidate: any }) => void;
  endCall: (data: { targetUserId: string; conversationId?: string }) => void;
  rejectCall: (data: { callerId: string; conversationId?: string }) => void;
  onCallAnswered: (callback: (data: { calleeId: string; answer: any }) => void) => () => void;
  onIceCandidate: (callback: (data: { fromUserId: string; candidate: any }) => void) => () => void;
  onCallEnded: (callback: (data: { fromUserId: string }) => void) => () => void;
  onCallRejected: (callback: (data: { calleeId: string }) => void) => () => void;
  // Read Receipts
  markMessageRead: (params: { messageId: string; conversationId?: string; channelId?: string }) => void;
  onConversationRead: (callback: (data: any) => void) => () => void;
  onChannelRead: (callback: (data: any) => void) => () => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [userStatuses, setUserStatuses] = useState<Record<string, { statusText?: string; presence?: "ONLINE" | "AWAY" | "DND" | "OFFLINE"; avatarUrl?: string; displayName?: string; showOnlinePresence?: boolean }>>({});
  const [incomingCall, setIncomingCall] = useState<IncomingCallData | null>(null);

  const messageListeners = useRef<Set<(msg: Message) => void>>(new Set());
  const messageUpdatedListeners = useRef<Set<(msg: Message) => void>>(new Set());
  const messageDeletedListeners = useRef<Set<(msgId: string) => void>>(new Set());
  const reactionListeners = useRef<Set<(data: { messageId: string; userId: string; emoji: string; action: "ADDED" | "REMOVED" }) => void>>(new Set());
  const reconnectListeners = useRef<Set<() => void>>(new Set());
  const activeChannelRooms = useRef<Set<string>>(new Set());
  const activeConversationRooms = useRef<Set<string>>(new Set());
  const lastTypingSent = useRef<number>(0);
  const desiredPresenceRef = useRef<"ONLINE" | "AWAY" | "DND" | "OFFLINE">("ONLINE");

  const callAnsweredListeners = useRef<Set<(data: { calleeId: string; answer: any }) => void>>(new Set());
  const iceCandidateListeners = useRef<Set<(data: { fromUserId: string; candidate: any }) => void>>(new Set());
  const earlyIceCandidatesRef = useRef<Map<string, any[]>>(new Map());
  const callEndedListeners = useRef<Set<(data: { fromUserId: string }) => void>>(new Set());
  const callRejectedListeners = useRef<Set<(data: { calleeId: string }) => void>>(new Set());
  const conversationReadListeners = useRef<Set<(data: any) => void>>(new Set());
  const channelReadListeners = useRef<Set<(data: any) => void>>(new Set());

  // Clear expired typing indicators
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => prev.filter((u) => u.expiresAt > now));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Initialize socket when user logs in
  useEffect(() => {
    let active = true;
    let cleanupLifecycleListeners: (() => void) | null = null;

    if (!user) {
      disconnectSocket();
      setSocket(null);
      setIsConnected(false);
      activeChannelRooms.current.clear();
      activeConversationRooms.current.clear();
      return;
    }

    async function initSocket() {
      const token = await apiClient.getSocketToken();
      if (!token || !active) return;

      const s = getSocket(token);
      setSocket(s);

      s.on("connect", () => {
        if (!active) return;
        setIsConnected(true);

        // Auto-rejoin all active rooms on initial connect and on reconnect
        activeChannelRooms.current.forEach((cid) => {
          s.emit("channel:join", { channelId: cid });
        });
        activeConversationRooms.current.forEach((cvid) => {
          s.emit("conversation:join", { conversationId: cvid });
        });

        // Trigger sync callbacks for any messages missed during disconnect/sleep
        reconnectListeners.current.forEach((cb) => {
          try {
            cb();
          } catch (err) {
            console.error("Reconnect callback failed:", err);
          }
        });
      });

      s.on("disconnect", () => {
        if (active) setIsConnected(false);
      });

      // Handle incoming messages
      const handleIncomingMessage = (msg: Message) => {
        messageListeners.current.forEach((listener) => listener(msg));
      };

      s.on("message:new", handleIncomingMessage);
      s.on("message:created", handleIncomingMessage);

      // Handle message updates and deletions
      s.on("message:updated", (updatedMsg: Message) => {
        messageUpdatedListeners.current.forEach((listener) => listener(updatedMsg));
      });
      s.on("message:deleted", (data: any) => {
        const id = typeof data === "string" ? data : data?.id || data?.messageId;
        if (id) {
          messageDeletedListeners.current.forEach((listener) => listener(id));
        }
      });
      s.on("message:reaction", (data: { messageId: string; userId: string; emoji: string; action: "ADDED" | "REMOVED" }) => {
        reactionListeners.current.forEach((listener) => listener(data));
      });

      // Handle typing events
      s.on("user:typing", (data: any) => {
        if (data.userId === user?.id) return;
        setTypingUsers((prev) => {
          const filtered = prev.filter((u) => u.userId !== data.userId);
          return [
            ...filtered,
            {
              userId: data.userId,
              displayName: data.displayName || "Someone",
              channelId: data.channelId,
              conversationId: data.conversationId,
              expiresAt: Date.now() + 4000,
            },
          ];
        });
      });

      // Synchronize workspace presence list on initial load/join
      s.on("workspace:presence:sync", (data: { workspaceId: string; onlineUserIds: string[] }) => {
        const onlineSet = new Set(data.onlineUserIds || []);
        setUserStatuses((prev) => {
          const next = { ...prev };
          // Mark all current users according to the sync list
          Object.keys(next).forEach((uid) => {
            if (uid !== user?.id && !onlineSet.has(uid) && next[uid]?.presence !== "OFFLINE") {
              next[uid] = {
                ...next[uid],
                presence: "OFFLINE",
              };
            }
          });
          // Set all online users, honoring privacy preferences
          onlineSet.forEach((uid) => {
            if (next[uid]?.showOnlinePresence !== false) {
              next[uid] = {
                ...next[uid],
                presence: next[uid]?.presence === "DND" || next[uid]?.presence === "AWAY" ? next[uid].presence : "ONLINE",
              };
            } else {
              next[uid] = {
                ...next[uid],
                presence: "OFFLINE",
              };
            }
          });
          return next;
        });
      });

      // Handle status and presence change events
      s.on("user:status:changed", (data: { userId: string; statusText?: string; presence?: "ONLINE" | "AWAY" | "DND" | "OFFLINE" }) => {
        setUserStatuses((prev) => {
          const isHidden = prev[data.userId]?.showOnlinePresence === false;
          return {
            ...prev,
            [data.userId]: {
              ...prev[data.userId],
              statusText: data.statusText,
              presence: isHidden ? "OFFLINE" : (data.presence || "ONLINE"),
            },
          };
        });
      });

      s.on("presence:changed", (data: { userId: string; status: "ONLINE" | "OFFLINE" | "AWAY" | "DND"; showOnlinePresence?: boolean }) => {
        setUserStatuses((prev) => {
          const isHidden = data.showOnlinePresence === false || (data.showOnlinePresence === undefined && prev[data.userId]?.showOnlinePresence === false);
          return {
            ...prev,
            [data.userId]: {
              ...prev[data.userId],
              statusText: prev[data.userId]?.statusText,
              presence: isHidden ? "OFFLINE" : data.status,
              showOnlinePresence: data.showOnlinePresence !== undefined ? data.showOnlinePresence : prev[data.userId]?.showOnlinePresence,
            },
          };
        });
      });

      s.on("user:privacy:updated", (data: { userId: string; showOnlinePresence?: boolean; showReadReceipts?: boolean }) => {
        setUserStatuses((prev) => ({
          ...prev,
          [data.userId]: {
            ...prev[data.userId],
            presence: data.showOnlinePresence === false ? "OFFLINE" : prev[data.userId]?.presence,
            showOnlinePresence: data.showOnlinePresence,
          },
        }));
      });

      s.on("user:profile:updated", (data: { userId: string; displayName?: string; avatarUrl?: string; statusText?: string }) => {
        setUserStatuses((prev) => ({
          ...prev,
          [data.userId]: {
            ...prev[data.userId],
            displayName: data.displayName || prev[data.userId]?.displayName,
            avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : prev[data.userId]?.avatarUrl,
            statusText: data.statusText !== undefined ? data.statusText : prev[data.userId]?.statusText,
          },
        }));
      });

      // Real-time Read Receipt Events
      s.on("conversation:read", (data: any) => {
        conversationReadListeners.current.forEach((cb) => cb(data));
      });

      s.on("channel:read", (data: any) => {
        channelReadListeners.current.forEach((cb) => cb(data));
      });

      // WebRTC Call Signaling Events
      s.on("call:incoming", (data: IncomingCallData) => {
        setIncomingCall(data);
      });

      s.on("call:answered", (data: { calleeId: string; answer: any }) => {
        callAnsweredListeners.current.forEach((cb) => cb(data));
      });

      s.on("call:ice-candidate", (data: { fromUserId: string; candidate: any }) => {
        if (iceCandidateListeners.current.size === 0) {
          const list = earlyIceCandidatesRef.current.get(data.fromUserId) || [];
          list.push(data.candidate);
          earlyIceCandidatesRef.current.set(data.fromUserId, list);
        } else {
          iceCandidateListeners.current.forEach((cb) => cb(data));
        }
      });

      s.on("call:ended", (data: { fromUserId: string }) => {
        setIncomingCall(null);
        earlyIceCandidatesRef.current.clear();
        callEndedListeners.current.forEach((cb) => cb(data));
      });

      s.on("call:rejected", (data: { calleeId: string }) => {
        setIncomingCall(null);
        earlyIceCandidatesRef.current.clear();
        callRejectedListeners.current.forEach((cb) => cb(data));
      });

      // --- Web Lifecycle Presence Tracking ---
      // When user tab resumes or gains focus, ensure their presence is synchronized
      const handleVisibilityChange = () => {
        if (document.visibilityState === "visible") {
          const targetPresence = desiredPresenceRef.current === "OFFLINE" ? "ONLINE" : desiredPresenceRef.current || "ONLINE";
          s.emit("presence:set", { status: targetPresence });
          if (user?.id) {
            setUserStatuses((prev) => ({
              ...prev,
              [user.id]: {
                ...prev[user.id],
                presence: targetPresence,
              },
            }));
          }
        }
      };

      const handlePageShow = () => {
        const targetPresence = desiredPresenceRef.current === "OFFLINE" ? "ONLINE" : desiredPresenceRef.current || "ONLINE";
        s.emit("presence:set", { status: targetPresence });
      };

      document.addEventListener("visibilitychange", handleVisibilityChange);
      window.addEventListener("pageshow", handlePageShow);

      cleanupLifecycleListeners = () => {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
        window.removeEventListener("pageshow", handlePageShow);
      };
    }

    initSocket();

    return () => {
      active = false;
      if (cleanupLifecycleListeners) {
        cleanupLifecycleListeners();
      }
    };
  }, [user]);

  const onNewMessage = useCallback((callback: (msg: Message) => void) => {
    messageListeners.current.add(callback);
    return () => {
      messageListeners.current.delete(callback);
    };
  }, []);

  const onMessageUpdated = useCallback((callback: (msg: Message) => void) => {
    messageUpdatedListeners.current.add(callback);
    return () => {
      messageUpdatedListeners.current.delete(callback);
    };
  }, []);

  const onMessageDeleted = useCallback((callback: (msgId: string) => void) => {
    messageDeletedListeners.current.add(callback);
    return () => {
      messageDeletedListeners.current.delete(callback);
    };
  }, []);

  const onMessageReaction = useCallback(
    (callback: (data: { messageId: string; userId: string; emoji: string; action: "ADDED" | "REMOVED" }) => void) => {
      reactionListeners.current.add(callback);
      return () => {
        reactionListeners.current.delete(callback);
      };
    },
    [],
  );

  const onReconnect = useCallback((callback: () => void) => {
    reconnectListeners.current.add(callback);
    return () => {
      reconnectListeners.current.delete(callback);
    };
  }, []);

  const joinChannel = useCallback(
    (channelId: string): Promise<boolean> => {
      activeChannelRooms.current.add(channelId);
      return new Promise((resolve) => {
        if (!socket || !socket.connected) {
          // Room registered and will be joined when socket connects/reconnects
          resolve(true);
          return;
        }
        socket.emit("channel:join", { channelId }, (ack: any) => {
          resolve(Boolean(ack?.success));
        });
      });
    },
    [socket],
  );

  const leaveChannel = useCallback(
    (channelId: string) => {
      activeChannelRooms.current.delete(channelId);
      if (socket && socket.connected) {
        socket.emit("channel:leave", { channelId });
      }
    },
    [socket],
  );

  const joinConversation = useCallback(
    (conversationId: string): Promise<boolean> => {
      activeConversationRooms.current.add(conversationId);
      return new Promise((resolve) => {
        if (!socket || !socket.connected) {
          // Room registered and will be joined when socket connects/reconnects
          resolve(true);
          return;
        }
        socket.emit("conversation:join", { conversationId }, (ack: any) => {
          resolve(Boolean(ack?.success));
        });
      });
    },
    [socket],
  );

  const leaveConversation = useCallback(
    (conversationId: string) => {
      activeConversationRooms.current.delete(conversationId);
      if (socket && socket.connected) {
        socket.emit("conversation:leave", { conversationId });
      }
    },
    [socket],
  );

  const sendMessage = useCallback(
    (payload: {
      channelId?: string;
      conversationId?: string;
      content: string;
      clientMessageId: string;
      type?: string;
      location?: { latitude: number; longitude: number; label?: string };
    }): Promise<{ success: boolean; message?: Message; error?: string }> => {
      return new Promise((resolve) => {
        if (!socket || !socket.connected) {
          // Fallback to REST API if socket is disconnected
          if (payload.channelId) {
            apiClient
              .sendChannelMessage(
                payload.channelId,
                payload.content,
                payload.clientMessageId,
              )
              .then((msg) => resolve({ success: true, message: msg }))
              .catch((err) => resolve({ success: false, error: err.message }));
          } else if (payload.conversationId) {
            apiClient
              .sendConversationMessage(
                payload.conversationId,
                payload.content,
                payload.clientMessageId,
              )
              .then((msg) => resolve({ success: true, message: msg }))
              .catch((err) => resolve({ success: false, error: err.message }));
          } else {
            resolve({ success: false, error: "No target room" });
          }
          return;
        }

        socket.emit("message:send", payload, (ack: any) => {
          if (ack?.success) {
            resolve({
              success: true,
              message: ack.message,
            });
          } else {
            resolve({
              success: false,
              error: ack?.error || "Failed to send message",
            });
          }
        });
      });
    },
    [socket],
  );

  const sendTyping = useCallback(
    (params: { channelId?: string; conversationId?: string }) => {
      if (!socket || !socket.connected) return;
      const now = Date.now();
      if (now - lastTypingSent.current > 3000) {
        lastTypingSent.current = now;
        socket.emit("typing:start", params);
      }
    },
    [socket],
  );

  const setPresence = useCallback(
    (presence: "ONLINE" | "AWAY" | "DND" | "OFFLINE") => {
      desiredPresenceRef.current = presence;
      if (user?.id) {
        setUserStatuses((prev) => ({
          ...prev,
          [user.id]: {
            ...prev[user.id],
            presence,
          },
        }));
      }
      if (socket?.connected) {
        socket.emit("presence:set", { status: presence });
      }
    },
    [socket, user],
  );

  const updateUserStatus = useCallback(
    async (statusText?: string, presence?: "ONLINE" | "AWAY" | "DND" | "OFFLINE", durationMinutes?: number) => {
      const expiresAt =
        durationMinutes && durationMinutes > 0
          ? new Date(Date.now() + durationMinutes * 60 * 1000).toISOString()
          : undefined;

      if (presence) {
        desiredPresenceRef.current = presence;
      }

      if (user?.id) {
        setUserStatuses((prev) => ({
          ...prev,
          [user.id]: {
            statusText: statusText !== undefined ? statusText : prev[user.id]?.statusText,
            presence: presence || prev[user.id]?.presence || "ONLINE",
            expiresAt,
          },
        }));

        // Frontend client-side timer fallback to auto-remove status
        if (durationMinutes && durationMinutes > 0 && statusText) {
          setTimeout(() => {
            setUserStatuses((prev) => ({
              ...prev,
              [user.id]: {
                ...prev[user.id],
                statusText: "",
                expiresAt: undefined,
              },
            }));
          }, durationMinutes * 60 * 1000);
        }
      }

      if (socket?.connected) {
        socket.emit("user:status:update", { statusText, presence, durationMinutes, expiresAt });
      }

      try {
        await apiClient.updateUserProfile({ statusText });
      } catch (err) {
        console.error("Failed to save status text to profile:", err);
      }
    },
    [socket, user],
  );

  const onCallAnswered = useCallback((cb: (data: { calleeId: string; answer: any }) => void) => {
    callAnsweredListeners.current.add(cb);
    return () => {
      callAnsweredListeners.current.delete(cb);
    };
  }, []);

  const onIceCandidate = useCallback((cb: (data: { fromUserId: string; candidate: any }) => void) => {
    iceCandidateListeners.current.add(cb);
    // Flush buffered ICE candidates immediately
    earlyIceCandidatesRef.current.forEach((candidates, fromUserId) => {
      candidates.forEach((cand) => {
        try {
          cb({ fromUserId, candidate: cand });
        } catch (e) {
          console.warn("Error replaying early ICE candidate:", e);
        }
      });
    });
    earlyIceCandidatesRef.current.clear();

    return () => {
      iceCandidateListeners.current.delete(cb);
    };
  }, []);

  const onCallEnded = useCallback((cb: (data: { fromUserId: string }) => void) => {
    callEndedListeners.current.add(cb);
    return () => {
      callEndedListeners.current.delete(cb);
    };
  }, []);

  const onCallRejected = useCallback((cb: (data: { calleeId: string }) => void) => {
    callRejectedListeners.current.add(cb);
    return () => {
      callRejectedListeners.current.delete(cb);
    };
  }, []);

  const initiateCall = useCallback((data: { targetUserId: string; conversationId?: string; channelId?: string; isVideo?: boolean; offer: any }) => {
    if (socket?.connected) {
      socket.emit("call:initiate", data);
    }
  }, [socket]);

  const answerCall = useCallback((data: { callerId: string; conversationId?: string; answer: any }) => {
    if (socket?.connected) {
      socket.emit("call:answer", data);
    }
  }, [socket]);

  const sendIceCandidate = useCallback((data: { targetUserId: string; candidate: any }) => {
    if (socket?.connected) {
      socket.emit("call:ice-candidate", data);
    }
  }, [socket]);

  const endCall = useCallback((data: { targetUserId: string; conversationId?: string }) => {
    if (socket?.connected) {
      socket.emit("call:end", data);
    }
    setIncomingCall(null);
  }, [socket]);

  const rejectCall = useCallback((data: { callerId: string; conversationId?: string }) => {
    if (socket?.connected) {
      socket.emit("call:reject", data);
    }
    setIncomingCall(null);
  }, [socket]);

  const clearIncomingCall = useCallback(() => {
    setIncomingCall(null);
  }, []);

  const markMessageRead = useCallback(
    (params: { messageId: string; conversationId?: string; channelId?: string }) => {
      if (socket?.connected && params.messageId) {
        socket.emit("message:read", params);
      }
    },
    [socket],
  );

  const onConversationRead = useCallback((cb: (data: any) => void) => {
    conversationReadListeners.current.add(cb);
    return () => {
      conversationReadListeners.current.delete(cb);
    };
  }, []);

  const onChannelRead = useCallback((cb: (data: any) => void) => {
    channelReadListeners.current.add(cb);
    return () => {
      channelReadListeners.current.delete(cb);
    };
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        typingUsers,
        userStatuses,
        updateUserStatus,
        setPresence,
        joinChannel,
        leaveChannel,
        joinConversation,
        leaveConversation,
        sendMessage,
        sendTyping,
        onNewMessage,
        onMessageUpdated,
        onMessageDeleted,
        onMessageReaction,
        onReconnect,
        incomingCall,
        clearIncomingCall,
        initiateCall,
        answerCall,
        sendIceCandidate,
        endCall,
        rejectCall,
        onCallAnswered,
        onIceCandidate,
        onCallEnded,
        onCallRejected,
        markMessageRead,
        onConversationRead,
        onChannelRead,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error("useSocket must be used within a SocketProvider");
  }
  return context;
}
