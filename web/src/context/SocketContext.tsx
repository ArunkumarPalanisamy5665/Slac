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

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  typingUsers: TypingUser[];
  joinChannel: (channelId: string) => Promise<boolean>;
  leaveChannel: (channelId: string) => void;
  joinConversation: (conversationId: string) => Promise<boolean>;
  sendMessage: (payload: {
    channelId?: string;
    conversationId?: string;
    content: string;
    clientMessageId: string;
    type?: string;
    location?: { latitude: number; longitude: number; label?: string };
  }) => Promise<{ success: boolean; message?: Message; error?: string }>;
  sendTyping: (params: { channelId?: string; conversationId?: string }) => void;
  onNewMessage: (callback: (msg: Message) => void) => () => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);

  const messageListeners = useRef<Set<(msg: Message) => void>>(new Set());
  const lastTypingSent = useRef<number>(0);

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

    if (!user) {
      disconnectSocket();
      setSocket(null);
      setIsConnected(false);
      return;
    }

    async function initSocket() {
      const token = await apiClient.getSocketToken();
      if (!token || !active) return;

      const s = getSocket(token);
      setSocket(s);

      s.on("connect", () => {
        if (active) setIsConnected(true);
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
    }

    initSocket();

    return () => {
      active = false;
    };
  }, [user]);

  const onNewMessage = useCallback((callback: (msg: Message) => void) => {
    messageListeners.current.add(callback);
    return () => {
      messageListeners.current.delete(callback);
    };
  }, []);

  const joinChannel = useCallback(
    (channelId: string): Promise<boolean> => {
      return new Promise((resolve) => {
        if (!socket || !socket.connected) {
          resolve(false);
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
      if (socket && socket.connected) {
        socket.emit("channel:leave", { channelId });
      }
    },
    [socket],
  );

  const joinConversation = useCallback(
    (conversationId: string): Promise<boolean> => {
      return new Promise((resolve) => {
        if (!socket || !socket.connected) {
          resolve(false);
          return;
        }
        socket.emit("conversation:join", { conversationId }, (ack: any) => {
          resolve(Boolean(ack?.success));
        });
      });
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

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        typingUsers,
        joinChannel,
        leaveChannel,
        joinConversation,
        sendMessage,
        sendTyping,
        onNewMessage,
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
