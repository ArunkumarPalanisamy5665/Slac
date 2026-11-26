"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { useAuth } from "./AuthContext";
import { useSocket } from "./SocketContext";
import { apiClient } from "../lib/api-client";
import { Workspace, Channel, Conversation, WorkspaceMember, Message } from "../lib/types";
import { useParams, useRouter } from "next/navigation";

interface WorkspaceContextType {
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  channels: Channel[];
  conversations: Conversation[];
  members: WorkspaceMember[];
  loadingWorkspaces: boolean;
  loadingChannels: boolean;
  loadingConversations: boolean;
  selectWorkspace: (id: string) => void;
  refreshWorkspaces: () => Promise<void>;
  refreshChannels: () => Promise<void>;
  refreshConversations: () => Promise<void>;
  refreshMembers: () => Promise<void>;
  createWorkspace: (name: string, slug: string) => Promise<Workspace>;
  createChannel: (
    name: string,
    topic?: string,
    type?: "PUBLIC" | "PRIVATE",
  ) => Promise<Channel>;
  createDirectMessage: (recipientId: string) => Promise<Conversation>;
  createGroupConversation: (
    memberIds: string[],
    name?: string,
  ) => Promise<Conversation>;
  isMobileNavOpen: boolean;
  setIsMobileNavOpen: (open: boolean) => void;
  toggleMobileNav: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(
  undefined,
);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const router = useRouter();
  const params = useParams();

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentWorkspace, setCurrentWorkspace] = useState<Workspace | null>(
    null,
  );
  const [channels, setChannels] = useState<Channel[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);

  const [loadingWorkspaces, setLoadingWorkspaces] = useState<boolean>(true);
  const [loadingChannels, setLoadingChannels] = useState<boolean>(false);
  const [loadingConversations, setLoadingConversations] =
    useState<boolean>(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState<boolean>(false);
  const toggleMobileNav = useCallback(() => setIsMobileNavOpen((prev) => !prev), []);

  const hasLoadedWorkspacesOnce = useRef<boolean>(false);
  const prevUserId = useRef<string | null>(null);

  const activeWorkspaceId = (params?.workspaceId as string) || null;

  // Auto-close mobile sidebar whenever route/channel/dm changes
  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [params?.channelId, params?.conversationId, params?.workspaceId]);

  // Refresh workspaces
  const refreshWorkspaces = useCallback(async () => {
    if (!user) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      setLoadingWorkspaces(false);
      hasLoadedWorkspacesOnce.current = false;
      prevUserId.current = null;
      return;
    }

    if (user.id !== prevUserId.current) {
      prevUserId.current = user.id;
      hasLoadedWorkspacesOnce.current = false;
    }

    if (!hasLoadedWorkspacesOnce.current) {
      setLoadingWorkspaces(true);
    }

    try {
      const data = await apiClient.getWorkspaces();
      hasLoadedWorkspacesOnce.current = true;
      if (data && Array.isArray(data)) {
        setWorkspaces(data);

        if (data.length > 0) {
          if (activeWorkspaceId) {
            const match = data.find((w: any) => w.id === activeWorkspaceId);
            if (match) {
              setCurrentWorkspace((prev) => (prev?.id === match.id ? prev : match));
            } else {
              // Current URL contains a workspace ID that this user is NOT a member of!
              // (e.g. from an expired session of another user)
              // Switch to user's first valid workspace and redirect to it!
              setCurrentWorkspace(data[0]);
              router.replace(`/${data[0].id}`);
            }
          } else {
            setCurrentWorkspace((prev) => prev || data[0]);
          }
        } else {
          // User has no workspaces yet! If they are on a workspace subpage, redirect to / root
          setCurrentWorkspace(null);
          if (activeWorkspaceId) {
            router.replace("/");
          }
        }
      }
    } catch (err: any) {
      if (err?.status === 401) {
        setWorkspaces([]);
        setCurrentWorkspace(null);
      }
    } finally {
      setLoadingWorkspaces(false);
    }
  }, [user?.id, activeWorkspaceId, router]);

  useEffect(() => {
    refreshWorkspaces();
  }, [refreshWorkspaces]);

  const currentWorkspaceId = currentWorkspace?.id;

  // Refresh channels when current workspace changes
  const refreshChannels = useCallback(async () => {
    if (!currentWorkspaceId) {
      setChannels([]);
      return;
    }
    setChannels((prev) => {
      if (prev.length === 0) setLoadingChannels(true);
      return prev;
    });
    try {
      const data = await apiClient.getChannels(currentWorkspaceId);
      setChannels(data || []);
    } catch {
      setChannels([]);
    } finally {
      setLoadingChannels(false);
    }
  }, [currentWorkspaceId]);

  // Refresh conversations when current workspace changes
  const refreshConversations = useCallback(async () => {
    if (!currentWorkspaceId) {
      setConversations([]);
      return;
    }
    setConversations((prev) => {
      if (prev.length === 0) setLoadingConversations(true);
      return prev;
    });
    try {
      const data = await apiClient.getConversations(currentWorkspaceId);
      setConversations(data || []);
    } catch {
      setConversations([]);
    } finally {
      setLoadingConversations(false);
    }
  }, [currentWorkspaceId]);

  // Refresh members
  const refreshMembers = useCallback(async () => {
    if (!currentWorkspaceId) {
      setMembers([]);
      return;
    }
    try {
      const data = await apiClient.getWorkspaceMembers(currentWorkspaceId);
      setMembers(data || []);
    } catch {
      setMembers([]);
    }
  }, [currentWorkspaceId]);

  useEffect(() => {
    if (currentWorkspace) {
      refreshChannels();
      refreshConversations();
      refreshMembers();
    }
  }, [currentWorkspace, refreshChannels, refreshConversations, refreshMembers]);

  // Real-time channel and membership synchronization across workspace users
  useEffect(() => {
    if (!socket || !currentWorkspace?.id) return;

    socket.emit("workspace:join", { workspaceId: currentWorkspace.id });

    const handleChannelCreated = (newChannel: Channel) => {
      if (newChannel.workspaceId === currentWorkspace.id) {
        setChannels((prev) => {
          if (prev.some((c) => c.id === newChannel.id)) return prev;
          return [...prev, newChannel];
        });
      }
    };

    const handleChannelUpdated = (updatedChannel: Channel) => {
      if (updatedChannel.workspaceId === currentWorkspace.id) {
        setChannels((prev) =>
          prev.map((c) => (c.id === updatedChannel.id ? { ...c, ...updatedChannel } : c))
        );
      }
    };

    const handleChannelArchived = (data: { channelId: string }) => {
      setChannels((prev) =>
        prev.map((c) => (c.id === data.channelId ? { ...c, isArchived: true } : c))
      );
    };

    const handleChannelUnarchived = (data: { channelId: string }) => {
      setChannels((prev) =>
        prev.map((c) => (c.id === data.channelId ? { ...c, isArchived: false } : c))
      );
    };

    const handleChannelDeleted = (data: { channelId: string }) => {
      setChannels((prev) => prev.filter((c) => c.id !== data.channelId));
    };

    const handleMembershipChange = () => {
      refreshChannels();
      refreshMembers();
    };

    const handleNewMessage = (newMsg: Message) => {
      if (newMsg?.conversationId) {
        setConversations((prev) => {
          const idx = prev.findIndex((c) => c.id === newMsg.conversationId);
          if (idx === -1) {
            refreshConversations();
            return prev;
          }
          const updated = [...prev];
          const conv = {
            ...updated[idx],
            lastMessage: newMsg,
            updatedAt: newMsg.createdAt || new Date().toISOString(),
          };
          updated.splice(idx, 1);
          return [conv, ...updated];
        });
      }
    };

    const handleMessageDeleted = (data: any) => {
      const deletedId = typeof data === "string" ? data : data?.id || data?.messageId;
      setConversations((prev) => {
        const needsRefresh = prev.some(
          (c) => c.lastMessage?.id === deletedId || (data?.conversationId && c.id === data.conversationId)
        );
        if (needsRefresh) {
          refreshConversations();
        }
        return prev;
      });
    };

    const handleMessageUpdated = (updatedMsg: Message) => {
      if (!updatedMsg) return;
      setConversations((prev) =>
        prev.map((c) => {
          if (c.lastMessage?.id === updatedMsg.id) {
            return {
              ...c,
              lastMessage: {
                ...c.lastMessage,
                ...updatedMsg,
              },
            };
          }
          return c;
        })
      );
    };

    const handleUserProfileUpdated = (payload: {
      userId: string;
      displayName?: string;
      avatarUrl?: string;
      statusText?: string;
    }) => {
      setMembers((prev) =>
        prev.map((m) => {
          if (m.userId === payload.userId || m.user?.id === payload.userId) {
            return {
              ...m,
              user: {
                ...m.user,
                displayName: payload.displayName || m.user?.displayName,
                avatarUrl: payload.avatarUrl !== undefined ? payload.avatarUrl : m.user?.avatarUrl,
                statusText: payload.statusText !== undefined ? payload.statusText : m.user?.statusText,
              },
            };
          }
          return m;
        })
      );

      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          participants: c.participants?.map((p: any) => {
            const pUid = p.user?.id || p.userId;
            if (pUid === payload.userId) {
              return {
                ...p,
                user: {
                  ...(p.user || {}),
                  displayName: payload.displayName || p.user?.displayName,
                  avatarUrl: payload.avatarUrl !== undefined ? payload.avatarUrl : p.user?.avatarUrl,
                  statusText: payload.statusText !== undefined ? payload.statusText : p.user?.statusText,
                },
              };
            }
            return p;
          }),
        }))
      );
    };

    const handleUserPrivacyUpdated = (payload: {
      userId: string;
      showOnlinePresence?: boolean;
      showReadReceipts?: boolean;
    }) => {
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          participants: c.participants?.map((p: any) => {
            const pUid = p.user?.id || p.userId;
            if (pUid === payload.userId) {
              return {
                ...p,
                user: {
                  ...(p.user || {}),
                  privacySetting: {
                    ...(p.user?.privacySetting || {}),
                    showOnlinePresence: payload.showOnlinePresence,
                    showReadReceipts: payload.showReadReceipts,
                  },
                },
              };
            }
            return p;
          }),
        }))
      );
    };

    socket.on("channel:created", handleChannelCreated);
    socket.on("channel:updated", handleChannelUpdated);
    socket.on("channel:archived", handleChannelArchived);
    socket.on("channel:unarchived", handleChannelUnarchived);
    socket.on("channel:deleted", handleChannelDeleted);
    socket.on("channel:member_joined", handleMembershipChange);
    socket.on("channel:member_added", handleMembershipChange);
    socket.on("channel:member_left", handleMembershipChange);
    socket.on("channel:access_revoked", handleMembershipChange);
    socket.on("channel:invited", handleMembershipChange);
    socket.on("message:new", handleNewMessage);
    socket.on("message:deleted", handleMessageDeleted);
    socket.on("message:updated", handleMessageUpdated);
    socket.on("user:profile:updated", handleUserProfileUpdated);
    socket.on("user:privacy:updated", handleUserPrivacyUpdated);

    return () => {
      socket.off("channel:created", handleChannelCreated);
      socket.off("channel:updated", handleChannelUpdated);
      socket.off("channel:archived", handleChannelArchived);
      socket.off("channel:unarchived", handleChannelUnarchived);
      socket.off("channel:deleted", handleChannelDeleted);
      socket.off("channel:member_joined", handleMembershipChange);
      socket.off("channel:member_added", handleMembershipChange);
      socket.off("channel:member_left", handleMembershipChange);
      socket.off("channel:access_revoked", handleMembershipChange);
      socket.off("channel:invited", handleMembershipChange);
      socket.off("message:new", handleNewMessage);
      socket.off("message:deleted", handleMessageDeleted);
      socket.off("message:updated", handleMessageUpdated);
      socket.off("user:profile:updated", handleUserProfileUpdated);
      socket.off("user:privacy:updated", handleUserPrivacyUpdated);
    };
  }, [socket, currentWorkspace?.id, refreshChannels, refreshMembers, refreshConversations]);

  const selectWorkspace = (id: string) => {
    const ws = workspaces.find((w) => w.id === id);
    if (ws) {
      setCurrentWorkspace(ws);
      router.push(`/${ws.id}`);
    }
  };

  const createWorkspace = async (
    name: string,
    slug: string,
  ): Promise<Workspace> => {
    const newWs = await apiClient.createWorkspace({ name, slug });
    // Optimistically update workspaces list so newly created and existing workspaces are immediately visible
    setWorkspaces((prev) => {
      const exists = prev.some((w) => w.id === newWs.id);
      return exists ? prev : [newWs, ...prev];
    });
    setCurrentWorkspace(newWs);
    // Refresh in background to get populated metadata/roles
    apiClient.getWorkspaces().then((data) => {
      if (data && Array.isArray(data)) setWorkspaces(data);
    }).catch(() => {});
    router.push(`/${newWs.id}`);
    return newWs;
  };

  const createChannel = async (
    name: string,
    topic?: string,
    type: "PUBLIC" | "PRIVATE" = "PUBLIC",
  ): Promise<Channel> => {
    if (!currentWorkspace) throw new Error("No active workspace");
    const newChan = await apiClient.createChannel(currentWorkspace.id, {
      name,
      topic,
      type,
    });
    await refreshChannels();
    return newChan;
  };

  const createDirectMessage = async (
    recipientId: string,
  ): Promise<Conversation> => {
    if (!currentWorkspace) throw new Error("No active workspace");
    const conv = await apiClient.createDirectConversation(
      currentWorkspace.id,
      recipientId,
    );
    await refreshConversations();
    return conv;
  };

  const createGroupConversation = async (
    memberIds: string[],
    name?: string,
  ): Promise<Conversation> => {
    if (!currentWorkspace) throw new Error("No active workspace");
    const conv = await apiClient.createGroupConversation(
      currentWorkspace.id,
      memberIds,
      name,
    );
    await refreshConversations();
    return conv;
  };

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        currentWorkspace,
        channels,
        conversations,
        members,
        loadingWorkspaces,
        loadingChannels,
        loadingConversations,
        selectWorkspace,
        refreshWorkspaces,
        refreshChannels,
        refreshConversations,
        refreshMembers,
        createWorkspace,
        createChannel,
        createDirectMessage,
        createGroupConversation,
        isMobileNavOpen,
        setIsMobileNavOpen,
        toggleMobileNav,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return context;
}
