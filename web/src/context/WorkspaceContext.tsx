"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { useAuth } from "./AuthContext";
import { apiClient } from "../lib/api-client";
import { Workspace, Channel, Conversation, WorkspaceMember } from "../lib/types";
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
  createWorkspace: (name: string, slug: string) => Promise<Workspace>;
  createChannel: (
    name: string,
    topic?: string,
    type?: "PUBLIC" | "PRIVATE",
  ) => Promise<Channel>;
  createDirectMessage: (recipientId: string) => Promise<Conversation>;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(
  undefined,
);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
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

  const activeWorkspaceId = (params?.workspaceId as string) || null;

  // Refresh workspaces
  const refreshWorkspaces = useCallback(async () => {
    if (!user) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      setLoadingWorkspaces(false);
      return;
    }

    setLoadingWorkspaces(true);
    try {
      const data = await apiClient.getWorkspaces();
      setWorkspaces(data || []);

      if (data && data.length > 0) {
        if (activeWorkspaceId) {
          const match = data.find((w: any) => w.id === activeWorkspaceId);
          if (match) setCurrentWorkspace(match);
          else setCurrentWorkspace(data[0]);
        } else if (!currentWorkspace) {
          setCurrentWorkspace(data[0]);
        }
      }
    } catch {
      setWorkspaces([]);
    } finally {
      setLoadingWorkspaces(false);
    }
  }, [user, activeWorkspaceId, currentWorkspace]);

  useEffect(() => {
    refreshWorkspaces();
  }, [refreshWorkspaces]);

  // Refresh channels when current workspace changes
  const refreshChannels = useCallback(async () => {
    if (!currentWorkspace) {
      setChannels([]);
      return;
    }
    setLoadingChannels(true);
    try {
      const data = await apiClient.getChannels(currentWorkspace.id);
      setChannels(data || []);
    } catch {
      setChannels([]);
    } finally {
      setLoadingChannels(false);
    }
  }, [currentWorkspace]);

  // Refresh conversations when current workspace changes
  const refreshConversations = useCallback(async () => {
    if (!currentWorkspace) {
      setConversations([]);
      return;
    }
    setLoadingConversations(true);
    try {
      const data = await apiClient.getConversations(currentWorkspace.id);
      setConversations(data || []);
    } catch {
      setConversations([]);
    } finally {
      setLoadingConversations(false);
    }
  }, [currentWorkspace]);

  // Refresh members
  const refreshMembers = useCallback(async () => {
    if (!currentWorkspace) {
      setMembers([]);
      return;
    }
    try {
      const data = await apiClient.getWorkspaceMembers(currentWorkspace.id);
      setMembers(data || []);
    } catch {
      setMembers([]);
    }
  }, [currentWorkspace]);

  useEffect(() => {
    if (currentWorkspace) {
      refreshChannels();
      refreshConversations();
      refreshMembers();
    }
  }, [currentWorkspace, refreshChannels, refreshConversations, refreshMembers]);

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
    await refreshWorkspaces();
    setCurrentWorkspace(newWs);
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
        createWorkspace,
        createChannel,
        createDirectMessage,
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
