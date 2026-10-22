export type UserRole = "OWNER" | "ADMIN" | "MEMBER" | "GUEST";
export type ChannelType = "PUBLIC" | "PRIVATE";
export type ConversationType = "DIRECT" | "GROUP";
export type MessageType = "TEXT" | "ATTACHMENT" | "LOCATION" | "SYSTEM";

export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  statusText?: string | null;
  isDeactivated?: boolean;
  createdAt?: string;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  role: UserRole;
  joinedAt: string;
  user: User;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  iconUrl?: string | null;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  role?: UserRole;
  membersCount?: number;
}

export interface Channel {
  id: string;
  workspaceId: string;
  name: string;
  topic?: string | null;
  type: ChannelType;
  isArchived: boolean;
  createdAt: string;
  isMember?: boolean;
}

export interface ConversationParticipant {
  id: string;
  userId: string;
  conversationId: string;
  role: UserRole;
  user: User;
}

export interface Conversation {
  id: string;
  workspaceId: string;
  type: ConversationType;
  title?: string | null;
  createdAt: string;
  updatedAt: string;
  participants: ConversationParticipant[];
}

export interface LocationShare {
  id: string;
  messageId: string;
  userId: string;
  latitude: number;
  longitude: number;
  label?: string | null;
  accuracy?: number | null;
  createdAt: string;
}

export interface Attachment {
  id: string;
  messageId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  downloadUrl?: string;
  isAvailable: boolean;
}

export interface MessageReaction {
  id: string;
  messageId: string;
  userId: string;
  emoji: string;
  createdAt: string;
  user?: User;
}

export interface Message {
  id: string;
  clientMessageId?: string | null;
  authorId: string;
  channelId?: string | null;
  conversationId?: string | null;
  content: string;
  type: MessageType;
  createdAt: string;
  updatedAt: string;
  author: User;
  reactions?: MessageReaction[];
  locationShare?: LocationShare | null;
  attachments?: Attachment[];
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data: T;
  meta?: {
    requestId?: string;
    nextCursor?: string;
    hasMore?: boolean;
    total?: number;
  };
  error?: {
    code: string;
    details?: Array<{ field?: string; message: string }> | null;
  };
}
