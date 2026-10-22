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
      messages: res.data,
      nextCursor: res.meta?.nextCursor,
    };
  }

  async sendChannelMessage(
    channelId: string,
    content: string,
    clientMessageId?: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/channels/${channelId}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          content,
          clientMessageId: clientMessageId || crypto.randomUUID(),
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
      messages: res.data,
      nextCursor: res.meta?.nextCursor,
    };
  }

  async sendConversationMessage(
    conversationId: string,
    content: string,
    clientMessageId?: string,
  ) {
    const res = await this.request<any>(
      `/api/proxy/conversations/${conversationId}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          content,
          clientMessageId: clientMessageId || crypto.randomUUID(),
        }),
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

  async deleteMessage(messageId: string) {
    const res = await this.request<any>(
      `/api/proxy/messages/${messageId}`,
      {
        method: "DELETE",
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
}

export const apiClient = new ApiClient();
