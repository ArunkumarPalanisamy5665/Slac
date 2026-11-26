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
  isLocked?: boolean;
  createdAt: string;
  isMember?: boolean;
  isRemoved?: boolean;
  userRole?: string | null;
}

export interface ChannelMember {
  id: string;
  channelId: string;
  userId: string;
  role: string;
  joinedAt: string;
  user: User;
}

export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  inviterId: string;
  email: string;
  role: UserRole;
  token?: string;
  expiresAt: string;
  isRevoked: boolean;
  createdAt: string;
}

export interface ConversationParticipant {
  id: string;
  userId?: string;
  conversationId?: string;
  role?: UserRole;
  user?: User;
  displayName?: string;
  email?: string;
  avatarUrl?: string | null;
  statusText?: string | null;
}

export interface Conversation {
  id: string;
  workspaceId: string;
  type: ConversationType;
  title?: string | null;
  name?: string | null;
  createdAt: string;
  updatedAt: string;
  participants: ConversationParticipant[];
  lastMessage?: Message | null;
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
  messageId?: string | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
  downloadUrl?: string;
  fileKey?: string;
  storageBucket?: string;
  status?: string;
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
  replyToId?: string | null;
  replyTo?: Message | null;
  content: string;
  type: MessageType;
  createdAt: string;
  updatedAt: string;
  isEdited?: boolean;
  deletedAt?: string | null;
  author: User;
  reactions?: MessageReaction[];
  locationShare?: LocationShare | null;
  attachments?: Attachment[];
  _count?: {
    replies: number;
  };
}

export interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: any;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface SearchResults {
  channels: Channel[];
  messages: Message[];
  members: WorkspaceMember[];
}

export interface ReadReceipt {
  userId: string;
  lastReadMessageId: string;
  lastReadAt?: string;
  conversationId?: string;
  channelId?: string;
  user?: {
    id: string;
    displayName: string;
    avatarUrl?: string | null;
  };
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
