import { io, Socket } from "socket.io-client";
import { Message } from "./types";

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3000";

let socketInstance: Socket | null = null;

export function getSocket(token?: string): Socket {
  if (socketInstance && socketInstance.connected) {
    return socketInstance;
  }

  if (socketInstance && token) {
    socketInstance.auth = { token };
    socketInstance.connect();
    return socketInstance;
  }

  socketInstance = io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    autoConnect: Boolean(token),
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export interface SocketEvents {
  onMessageNew: (callback: (msg: Message) => void) => () => void;
  onMessageUpdated: (callback: (data: { id: string; content: string }) => void) => () => void;
  onMessageDeleted: (callback: (data: { id: string }) => void) => () => void;
  onUserTyping: (callback: (data: { userId: string; displayName: string; channelId?: string; conversationId?: string }) => void) => () => void;
  onPresenceChanged: (callback: (data: { userId: string; status: "ONLINE" | "AWAY" | "OFFLINE" }) => void) => () => void;
  sendMessage: (payload: {
    channelId?: string;
    conversationId?: string;
    content: string;
    clientMessageId: string;
    type?: string;
    location?: { latitude: number; longitude: number; label?: string };
  }) => Promise<{ success: boolean; message: Message; duplicate?: boolean }>;
  joinChannel: (channelId: string) => Promise<{ success: boolean; error?: string }>;
  joinConversation: (conversationId: string) => Promise<{ success: boolean; error?: string }>;
  sendTyping: (params: { channelId?: string; conversationId?: string }) => void;
}
