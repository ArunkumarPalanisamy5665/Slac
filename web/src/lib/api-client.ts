import { ApiResponse } from "./types";

export class ApiClientError extends Error {
  code: string;
  statusCode: number;
  requestId?: string;
  details?: Array<{ field?: string; message: string }> | null;

  constructor(
    message: string,
    code = "UNKNOWN_ERROR",
    statusCode = 500,
    requestId?: string,
    details?: Array<{ field?: string; message: string }> | null,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.statusCode = statusCode;
    this.requestId = requestId;
    this.details = details;
  }
}

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

class ApiClient {
  private async request<T>(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const requestId = crypto.randomUUID();

    let url = endpoint;
    if (options.params) {
      const searchParams = new URLSearchParams();
      Object.entries(options.params).forEach(([key, val]) => {
        if (val !== undefined && val !== null) {
          searchParams.append(key, String(val));
        }
      });
      const qs = searchParams.toString();
      if (qs) {
        url += (url.includes("?") ? "&" : "?") + qs;
      }
    }

    const headers = new Headers(options.headers || {});
    if (!headers.has("Content-Type") && options.body) {
      headers.set("Content-Type", "application/json");
    }
    headers.set("x-request-id", requestId);

    let res: Response;
    try {
      res = await fetch(url, {
        ...options,
        headers,
      });
    } catch {
      throw new ApiClientError(
        "Network connection error. Please check your internet connection.",
        "NETWORK_ERROR",
        0,
        requestId,
      );
    }

    let payload: any;
    try {
      payload = await res.json();
    } catch {
      payload = {
        success: res.ok,
        message: res.statusText,
      };
    }

    if (!res.ok || payload.success === false) {
      const errorCode = payload.error?.code || `HTTP_${res.status}`;
      const errorMessage =
        payload.message || payload.error?.message || "An error occurred";
      const details = payload.error?.details || null;
      const respReqId = payload.meta?.requestId || requestId;

      throw new ApiClientError(
        errorMessage,
        errorCode,
        res.status,
        respReqId,
        details,
      );
    }

    return payload as ApiResponse<T>;
  }

  // Auth Endpoints
  async login(credentials: { email: string; password: string }) {
    const res = await this.request<{ user: any }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    return res.data.user;
  }

  async register(data: {
    email: string;
    password: string;
    displayName: string;
  }) {
    const res = await this.request<{ user: any }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data.user;
  }

  async getMe() {
    const res = await this.request<any>("/api/auth/me", {
      method: "GET",
    });
    return res.data;
  }

  async logout() {
    await this.request("/api/auth/logout", {
      method: "POST",
    });
  }

  async getSocketToken(): Promise<string | null> {
    try {
      const res = await fetch("/api/auth/token");
      if (res.ok) {
        const data = await res.json();
        return data.token || null;
      }
    } catch {
      // ignore
    }
    return null;
  }

  // Workspaces Endpoints (routed via proxy)
  async getWorkspaces() {
    const res = await this.request<any[]>("/api/proxy/workspaces");
    return res.data;
  }

  async createWorkspace(data: { name: string; slug: string; iconUrl?: string }) {
    const res = await this.request<any>("/api/proxy/workspaces", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  }

  async getWorkspace(workspaceId: string) {
    const res = await this.request<any>(`/api/proxy/workspaces/${workspaceId}`);
    return res.data;
  }

  async getWorkspaceMembers(workspaceId: string) {
    const res = await this.request<any[]>(
      `/api/proxy/workspaces/${workspaceId}/members`,
    );
    return res.data;
  }

  // Channels Endpoints
  async getChannels(workspaceId: string) {
    const res = await this.request<any[]>(
      `/api/proxy/workspaces/${workspaceId}/channels`,
    );
    return res.data;
  }

  async createChannel(
    workspaceId: string,
    data: { name: string; topic?: string; type: "PUBLIC" | "PRIVATE" },
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/channels`,
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    );
    return res.data;
  }

  async getChannel(channelId: string) {
    const res = await this.request<any>(`/api/proxy/channels/${channelId}`);
    return res.data;
  }

  async joinChannel(channelId: string) {
    const res = await this.request<any>(`/api/proxy/channels/${channelId}/join`, {
      method: "POST",
    });
    return res.data;
  }

  async leaveChannel(channelId: string) {
    const res = await this.request<any>(`/api/proxy/channels/${channelId}/leave`, {
      method: "POST",
    });
    return res.data;
  }

  // Conversations Endpoints
  async getConversations(workspaceId: string) {
    const res = await this.request<any[]>(
      `/api/proxy/workspaces/${workspaceId}/conversations`,
    );
    return res.data;
  }

  async createDirectConversation(
    workspaceId: string,
    recipientId: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/conversations/direct`,
      {
        method: "POST",
        body: JSON.stringify({ recipientId }),
      },
    );
    return res.data;
  }

  async getConversation(conversationId: string) {
    const res = await this.request<any>(
      `/api/proxy/conversations/${conversationId}`,
    );
    return res.data;
  }

  // Messages Endpoints
  async getChannelMessages(channelId: string, limit = 50, cursor?: string) {
    const res = await this.request<any[]>(
      `/api/proxy/channels/${channelId}/messages`,
      {
        params: { limit, cursor },
      },
    );
    return {
      messages: res.data || [],
      nextCursor: res.meta?.nextCursor,
      readReceipts: (res.meta as any)?.readReceipts || [],
    };
  }

  async sendChannelMessage(
    channelId: string,
    content: string,
    clientMessageId?: string,
    replyToId?: string,
    attachmentIds?: string[],
  ) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          content,
          clientMessageId: clientMessageId || crypto.randomUUID(),
          ...(replyToId && { replyToId }),
          ...(attachmentIds && { attachmentIds }),
        }),
      },
    );
    return res.data;
  }

  async getConversationMessages(
    conversationId: string,
    limit = 50,
    cursor?: string,
  ) {
    const res = await this.request<any[]>(
      `/api/proxy/conversations/${conversationId}/messages`,
      {
        params: { limit, cursor },
      },
    );
    return {
      messages: res.data || [],
      nextCursor: res.meta?.nextCursor,
      readReceipts: (res.meta as any)?.readReceipts || [],
    };
  }

  async sendConversationMessage(
    conversationId: string,
    content: string,
    clientMessageId?: string,
    replyToId?: string,
    attachmentIds?: string[],
  ) {
    const res = await this.request<any>(
      `/api/proxy/conversations/${conversationId}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          content,
          clientMessageId: clientMessageId || crypto.randomUUID(),
          ...(replyToId && { replyToId }),
          ...(attachmentIds && { attachmentIds }),
        }),
      },
    );
    return res.data;
  }

  async editMessage(messageId: string, content: string) {
    const res = await this.request<any>(
      `/api/proxy/messages/${messageId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ content }),
      },
    );
    return res.data;
  }

  async addReaction(messageId: string, emoji: string) {
    const res = await this.request<any>(
      `/api/proxy/messages/${messageId}/reactions`,
      {
        method: "POST",
        body: JSON.stringify({ emoji }),
      },
    );
    return res.data;
  }

  async removeReaction(messageId: string, emoji: string) {
    const res = await this.request<any>(
      `/api/proxy/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`,
      {
        method: "DELETE",
      },
    );
    return res.data;
  }

  async deleteMessage(messageId: string) {
    const res = await this.request<any>(
      `/api/proxy/messages/${messageId}`,
      {
        method: "DELETE",
      },
    );
    return res.data;
  }

  async markChannelRead(channelId: string, messageId: string) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/read`,
      {
        method: "POST",
        body: JSON.stringify({ messageId }),
      },
    );
    return res.data;
  }

  async markConversationRead(conversationId: string, messageId: string) {
    const res = await this.request<any>(
      `/api/proxy/conversations/${conversationId}/read`,
      {
        method: "POST",
        body: JSON.stringify({ messageId }),
      },
    );
    return res.data;
  }

  // Attachments Endpoints
  async authorizeUpload(data: {
    fileName: string;
    fileSize: number;
    mimeType: string;
    channelId?: string;
    conversationId?: string;
    messageId?: string;
  }) {
    const res = await this.request<{
      attachmentId: string;
      fileKey: string;
      uploadUrl: string;
      expiresInSeconds: number;
    }>("/api/proxy/attachments/authorize-upload", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  }

  async uploadFileToStorage(uploadUrl: string, file: File | Blob): Promise<boolean> {
    try {
      const res = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
        },
        body: file,
      });
      return res.ok;
    } catch {
      // If direct S3 fails in local test environment without real S3, proceed gracefully
      return false;
    }
  }

  async completeUpload(attachmentId: string) {
    const res = await this.request<any>(
      `/api/proxy/attachments/${attachmentId}/complete`,
      {
        method: "POST",
      },
    );
    return res.data;
  }

  async getAttachmentDownloadUrl(attachmentId: string, inline = false) {
    const res = await this.request<{
      fileName: string;
      mimeType: string;
      fileSize: number;
      downloadUrl: string;
      expiresInSeconds: number;
    }>(
      `/api/proxy/attachments/${attachmentId}/download-url${inline ? "?inline=true" : ""}`,
    );
    return res.data;
  }

  // Search Endpoint
  async searchWorkspace(workspaceId: string, query: string) {
    const res = await this.request<{
      channels: any[];
      messages: any[];
      members: any[];
    }>(`/api/proxy/workspaces/${workspaceId}/search`, {
      params: { q: query },
    });
    return res.data;
  }

  // Workspace Invitations & Members
  async createWorkspaceInvitation(
    workspaceId: string,
    email: string,
    role: "ADMIN" | "MEMBER" | "GUEST" = "MEMBER",
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/invitations`,
      {
        method: "POST",
        body: JSON.stringify({ email, role }),
      },
    );
    return res.data;
  }

  async listWorkspaceInvitations(workspaceId: string) {
    const res = await this.request<any[]>(
      `/api/proxy/workspaces/${workspaceId}/invitations`,
    );
    return res.data;
  }

  async resendWorkspaceInvitation(
    workspaceId: string,
    invitationId: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/invitations/${invitationId}/resend`,
      {
        method: "POST",
      },
    );
    return res.data;
  }

  async revokeWorkspaceInvitation(
    workspaceId: string,
    invitationId: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/invitations/${invitationId}`,
      {
        method: "DELETE",
      },
    );
    return res.data;
  }

  async acceptInvitation(token: string, workspaceId: string) {
    const res = await this.request<any>("/api/proxy/invitations/accept", {
      method: "POST",
      body: JSON.stringify({ token, workspaceId }),
    });
    return res.data;
  }

  async listReceivedInvitations() {
    const res = await this.request<any[]>("/api/proxy/invitations/received");
    return res.data;
  }

  async acceptReceivedInvitation(invitationId: string) {
    const res = await this.request<any>(
      `/api/proxy/invitations/${invitationId}/accept`,
      {
        method: "POST",
      },
    );
    return res.data;
  }

  async declineReceivedInvitation(invitationId: string) {
    const res = await this.request<any>(
      `/api/proxy/invitations/${invitationId}/decline`,
      {
        method: "POST",
      },
    );
    return res.data;
  }

  // Unified Mail Engine
  async listMailAccounts(workspaceId: string) {
    const res = await this.request<any[]>(
      `/api/proxy/workspaces/${workspaceId}/mail/accounts`,
    );
    return res.data;
  }

  async createMailAccount(
    workspaceId: string,
    payload: { address: string; displayName: string; isShared?: boolean; isDefault?: boolean },
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/mail/accounts`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return res.data;
  }

  async listMailThreads(
    workspaceId: string,
    folder: "inbox" | "shared" | "assigned" | "sent" | "closed" = "inbox",
    q?: string,
  ) {
    const res = await this.request<any[]>(
      `/api/proxy/workspaces/${workspaceId}/mail/threads`,
      { params: q ? { folder, q } : { folder } },
    );
    return res.data;
  }

  async getMailThread(workspaceId: string, threadId: string) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/mail/threads/${threadId}`,
    );
    return res.data;
  }

  async sendMail(
    workspaceId: string,
    payload: {
      accountId?: string;
      to: string[];
      cc?: string[];
      subject: string;
      bodyText: string;
    },
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/mail/send`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return res.data;
  }

  async replyMailThread(
    workspaceId: string,
    threadId: string,
    payload: { bodyText: string; isInternalNote?: boolean },
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/mail/threads/${threadId}/reply`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return res.data;
  }

  async updateMailThread(
    workspaceId: string,
    threadId: string,
    payload: {
      status?: "OPEN" | "SNOOZED" | "CLOSED";
      isUnread?: boolean;
      assignedToId?: string | null;
      linkedChannelId?: string | null;
    },
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/mail/threads/${threadId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    return res.data;
  }

  // Custom Domains & Routing Rules
  async listDomains(workspaceId: string) {
    const res = await this.request<any[]>(
      `/api/proxy/workspaces/${workspaceId}/domains`,
    );
    return res.data;
  }

  async addDomain(workspaceId: string, domain: string, isPrimary = false) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/domains`,
      {
        method: "POST",
        body: JSON.stringify({ domain, isPrimary }),
      },
    );
    return res.data;
  }

  async verifyDomain(workspaceId: string, domainId: string) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/domains/${domainId}/verify`,
      {
        method: "POST",
      },
    );
    return res.data;
  }

  async deleteDomain(workspaceId: string, domainId: string) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/domains/${domainId}`,
      {
        method: "DELETE",
      },
    );
    return res.data;
  }

  async addRoutingRule(
    workspaceId: string,
    domainId: string,
    payload: {
      matchAddress: string;
      targetType: "CHANNEL" | "SHARED_INBOX" | "USER";
      targetId: string;
      autoReplyEnabled?: boolean;
    },
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/domains/${domainId}/rules`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return res.data;
  }

  async toggleRoutingRule(
    workspaceId: string,
    ruleId: string,
    active: boolean,
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/domains/rules/${ruleId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ active }),
      },
    );
    return res.data;
  }

  async deleteRoutingRule(workspaceId: string, ruleId: string) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/domains/rules/${ruleId}`,
      {
        method: "DELETE",
      },
    );
    return res.data;
  }

  // Chat <-> Email Thread Conversions
  async convertEmailToChannel(
    workspaceId: string,
    threadId: string,
    channelId: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/conversions/email/${threadId}/to-channel`,
      {
        method: "POST",
        body: JSON.stringify({ channelId }),
      },
    );
    return res.data;
  }

  async convertChatToEmail(
    workspaceId: string,
    messageId: string,
    to: string[],
    subject: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/conversions/chat/${messageId}/to-email`,
      {
        method: "POST",
        body: JSON.stringify({ to, subject }),
      },
    );
    return res.data;
  }

  // Hybrid Voice-to-Text Transcription
  async transcribeAttachment(
    attachmentId: string,
    language = "en",
    audioUrl?: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/attachments/${attachmentId}/transcribe`,
      {
        method: "POST",
        body: JSON.stringify({ language, ...(audioUrl ? { audioUrl } : {}) }),
      },
    );
    return res.data;
  }

  async getAttachmentTranscript(attachmentId: string) {
    const res = await this.request<any>(
      `/api/proxy/attachments/${attachmentId}/transcript`,
    );
    return res.data;
  }

  async updateWorkspaceMemberRole(
    workspaceId: string,
    targetUserId: string,
    role: "ADMIN" | "MEMBER" | "GUEST",
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/members/${targetUserId}/role`,
      {
        method: "PATCH",
        body: JSON.stringify({ role }),
      },
    );
    return res.data;
  }

  async removeWorkspaceMember(workspaceId: string, targetUserId: string) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/members/${targetUserId}`,
      {
        method: "DELETE",
      },
    );
    return res.data;
  }

  // Channel Administration
  async updateChannel(
    channelId: string,
    data: { name?: string; topic?: string },
  ) {
    const res = await this.request<any>(`/api/proxy/channels/${channelId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    return res.data;
  }

  async getChannelMembers(channelId: string) {
    const res = await this.request<any[]>(
      `/api/proxy/channels/${channelId}/members`,
    );
    return res.data;
  }

  async addChannelMember(channelId: string, userId: string) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/members`,
      {
        method: "POST",
        body: JSON.stringify({ userId }),
      },
    );
    return res.data;
  }

  async removeChannelMember(channelId: string, targetUserId: string) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/members/${targetUserId}`,
      {
        method: "DELETE",
      },
    );
    return res.data;
  }

  async updateChannelMemberRole(
    channelId: string,
    targetUserId: string,
    role: "ADMIN" | "MEMBER",
  ) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/members/${targetUserId}/role`,
      {
        method: "PATCH",
        body: JSON.stringify({ role }),
      },
    );
    return res.data;
  }

  async archiveChannel(channelId: string) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/archive`,
      {
        method: "POST",
      },
    );
    return res.data;
  }

  async unarchiveChannel(channelId: string) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/unarchive`,
      {
        method: "POST",
      },
    );
    return res.data;
  }

  async lockChannel(channelId: string) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/lock`,
      {
        method: "POST",
      },
    );
    return res.data;
  }

  async unlockChannel(channelId: string) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/unlock`,
      {
        method: "POST",
      },
    );
    return res.data;
  }

  async deleteChannel(channelId: string) {
    const res = await this.request<any>(`/api/proxy/channels/${channelId}`, {
      method: "DELETE",
    });
    return res.data;
  }

  // User Profile & Privacy
  async getUserProfile() {
    const res = await this.request<any>("/api/proxy/users/profile");
    return res.data;
  }

  async updateUserProfile(data: {
    displayName?: string;
    avatarUrl?: string;
    statusText?: string;
  }) {
    const res = await this.request<any>("/api/proxy/users/profile", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    return res.data;
  }

  async updateUserPrivacy(data: {
    showOnlinePresence?: boolean;
    showLastSeen?: boolean;
    showReadReceipts?: boolean;
    allowNearbyDiscovery?: boolean;
  }) {
    const res = await this.request<any>("/api/proxy/users/privacy", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    return res.data;
  }

  // Notifications
  async getNotifications() {
    const res = await this.request<any[]>("/api/proxy/notifications");
    return res.data;
  }

  async markNotificationRead(notificationId: string) {
    const res = await this.request<any>(
      `/api/proxy/notifications/${notificationId}/read`,
      {
        method: "PATCH",
      },
    );
    return res.data;
  }

  async markAllNotificationsRead() {
    const res = await this.request<any>(
      "/api/proxy/notifications/read-all",
      {
        method: "PATCH",
      },
    );
    return res.data;
  }

  async shareLocation(data: {
    channelId?: string;
    conversationId?: string;
    latitude: number;
    longitude: number;
    label?: string;
  }) {
    const res = await this.request<any>("/api/proxy/locations/share", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  }

  async optInNearbyLocation(data: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    durationMinutes?: number;
  }) {
    const res = await this.request<any>("/api/proxy/locations/nearby/opt-in", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  }

  // Workspace Additional Actions
  async updateWorkspace(
    workspaceId: string,
    data: { name?: string; iconUrl?: string },
  ) {
    const res = await this.request<any>(`/api/proxy/workspaces/${workspaceId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    return res.data;
  }

  async archiveWorkspace(workspaceId: string) {
    const res = await this.request<any>(`/api/proxy/workspaces/${workspaceId}`, {
      method: "DELETE",
    });
    return res.data;
  }

  async transferWorkspaceOwnership(workspaceId: string, newOwnerId: string) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/transfer-ownership`,
      {
        method: "POST",
        body: JSON.stringify({ newOwnerId }),
      },
    );
    return res.data;
  }

  // Channel Bulk/Batch Members
  async addChannelMembersBatch(channelId: string, userIds: string[]) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/members/batch`,
      {
        method: "POST",
        body: JSON.stringify({ userIds }),
      },
    );
    return res.data;
  }

  async addEligibleMembersBulk(channelId: string) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/members/bulk-workspace`,
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    );
    return res.data;
  }

  // Group Conversations
  async createGroupConversation(
    workspaceId: string,
    memberIdsOrParticipants: string[],
    nameOrTitle?: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/workspaces/${workspaceId}/conversations/group`,
      {
        method: "POST",
        body: JSON.stringify({
          memberIds: memberIdsOrParticipants,
          name: nameOrTitle || "Group Conversation",
        }),
      },
    );
    return res.data;
  }

  async updateConversation(
    conversationId: string,
    data: { name?: string; title?: string },
  ) {
    const res = await this.request<any>(
      `/api/proxy/conversations/${conversationId}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          name: data.name || data.title,
        }),
      },
    );
    return res.data;
  }

  async addConversationMember(conversationId: string, userIdOrMembers: string | string[]) {
    const memberIds = Array.isArray(userIdOrMembers) ? userIdOrMembers : [userIdOrMembers];
    const res = await this.request<any>(
      `/api/proxy/conversations/${conversationId}/members`,
      {
        method: "POST",
        body: JSON.stringify({ memberIds }),
      },
    );
    return res.data;
  }

  async removeConversationMember(
    conversationId: string,
    targetUserId: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/conversations/${conversationId}/members/${targetUserId}`,
      {
        method: "DELETE",
      },
    );
    return res.data;
  }

  async deleteConversation(conversationId: string) {
    try {
      const res = await this.request<any>(
        `/api/proxy/conversations/${conversationId}`,
        {
          method: "DELETE",
        },
      );
      return res.data;
    } catch {
      return null;
    }
  }

  // Account Management & Password
  async changePassword(passwords: {
    currentPassword: string;
    newPassword: string;
  }) {
    const res = await this.request<any>("/api/proxy/auth/password/change", {
      method: "POST",
      body: JSON.stringify(passwords),
    });
    return res.data;
  }

  async requestPasswordReset(email: string) {
    const res = await this.request<any>(
      "/api/proxy/auth/password/reset-request",
      {
        method: "POST",
        body: JSON.stringify({ email }),
      },
    );
    return res.data;
  }

  async resetPassword(data: { token: string; newPassword: string }) {
    const res = await this.request<any>("/api/proxy/auth/password/reset", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  }

  async getSessions() {
    const res = await this.request<any[]>("/api/proxy/auth/sessions");
    return res.data;
  }

  async deleteAccount() {
    const res = await this.request<any>("/api/proxy/users/account", {
      method: "DELETE",
    });
    return res.data;
  }

  async searchUsers(query: string) {
    const res = await this.request<any[]>("/api/proxy/users/search", {
      params: { q: query },
    });
    return res.data;
  }

  // Notification Preferences
  async updateNotificationPreferences(preferences: {
    enablePush?: boolean;
    enableEmail?: boolean;
    dndEnabled?: boolean;
    dndStart?: string;
    dndEnd?: string;
    pushNotifications?: boolean;
    emailNotifications?: boolean;
  }) {
    const payload: Record<string, any> = {};
    if (preferences.enablePush !== undefined) payload.enablePush = preferences.enablePush;
    else if (preferences.pushNotifications !== undefined) payload.enablePush = preferences.pushNotifications;

    if (preferences.enableEmail !== undefined) payload.enableEmail = preferences.enableEmail;
    else if (preferences.emailNotifications !== undefined) payload.enableEmail = preferences.emailNotifications;

    if (preferences.dndEnabled !== undefined) payload.dndEnabled = preferences.dndEnabled;
    if (preferences.dndStart !== undefined) payload.dndStart = preferences.dndStart;
    if (preferences.dndEnd !== undefined) payload.dndEnd = preferences.dndEnd;

    const res = await this.request<any>(
      "/api/proxy/notifications/preferences",
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    return res.data;
  }

  // Device Registration
  async getDevices() {
    const res = await this.request<any[]>("/api/proxy/devices");
    return res.data;
  }

  async registerDeviceToken(token: string, platform: "WEB" | "IOS" | "ANDROID" = "WEB") {
    const res = await this.request<any>("/api/proxy/devices/token", {
      method: "POST",
      body: JSON.stringify({ token, platform }),
    });
    return res.data;
  }

  async deleteDeviceToken(token: string) {
    const res = await this.request<any>(`/api/proxy/devices/token/${token}`, {
      method: "DELETE",
    });
    return res.data;
  }

  // --- Calling & Agora RTC APIs ---
  async initiateCall(payload: {
    receiverId: string;
    conversationId?: string;
    callType?: "AUDIO" | "VIDEO";
  }) {
    const res = await this.request<{
      call?: any;
      agora?: {
        appId: string;
        channelName: string;
        uid: number;
        token: string;
        expiresAt: string;
      };
      isBusy?: boolean;
      message?: string;
    }>("/api/proxy/calls/initiate", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return (res as any).data || res;
  }

  async acceptCall(callId: string) {
    const res = await this.request<{
      call: any;
      agora: {
        appId: string;
        channelName: string;
        uid: number;
        token: string;
        expiresAt: string;
      };
    }>(`/api/proxy/calls/${callId}/accept`, {
      method: "POST",
    });
    return (res as any).data || res;
  }

  async rejectCall(callId: string, reason?: string) {
    const res = await this.request<{ success: boolean; call: any }>(
      `/api/proxy/calls/${callId}/reject`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      },
    );
    return (res as any).data || res;
  }

  async endCall(callId: string, reason?: string) {
    const res = await this.request<{ success: boolean; call: any }>(
      `/api/proxy/calls/${callId}/end`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      },
    );
    return (res as any).data || res;
  }

  async getCall(callId: string) {
    const res = await this.request<any>(`/api/proxy/calls/${callId}`);
    return (res as any).data || res;
  }

  async getCallHistory(limit = 20) {
    const res = await this.request<any[]>("/api/proxy/calls/history", {
      params: { limit },
    });
    return (res as any).data || res;
  }

  async getAgoraToken(payload: {
    channelName: string;
    callId?: string;
    meetingId?: string;
    role?: "publisher" | "subscriber";
  }) {
    const res = await this.request<{
      appId: string;
      channelName: string;
      uid: number;
      token: string;
      expiresAt: string;
    }>("/api/proxy/calls/agora-token", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return (res as any).data || res;
  }

  async startOrJoinHuddle(payload: { channelId: string; workspaceId: string }) {
    const res = await this.request<{
      meeting: any;
      participant: any;
      agora: {
        appId: string;
        channelName: string;
        uid: number;
        token: string;
        expiresAt: string;
      };
    }>("/api/proxy/calls/meetings/huddle/start", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return (res as any).data || res;
  }

  async leaveHuddle(meetingId: string) {
    const res = await this.request<{ success: boolean; remainingParticipants: number }>(
      `/api/proxy/calls/meetings/huddle/${meetingId}/leave`,
      {
        method: "POST",
      },
    );
    return (res as any).data || res;
  }

  async getActiveHuddle(channelId: string) {
    const res = await this.request<{ active: boolean; meeting: any | null }>(
      `/api/proxy/calls/meetings/huddle/${channelId}`,
    );
    return (res as any).data || res;
  }
}

export const apiClient = new ApiClient();
