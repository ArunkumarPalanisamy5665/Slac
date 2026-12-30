"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { apiClient } from "../lib/api-client";
import { agoraService } from "../features/calls/services/agoraService";
import { useAuth } from "./AuthContext";
import { useSocket } from "./SocketContext";
import type { UID, IAgoraRTCRemoteUser } from "agora-rtc-sdk-ng";

export interface HuddleParticipant {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
  role: "HOST" | "PARTICIPANT";
  isMuted: boolean;
  isVideoEnabled: boolean;
  isScreenSharing: boolean;
  isSpeaking: boolean;
  agoraUid?: number;
}

export interface ActiveHuddle {
  meetingId: string;
  channelId: string;
  channelName: string;
  channelTitle?: string;
  workspaceId: string;
  hostId: string;
  isMuted: boolean;
  isVideoEnabled: boolean;
  isScreenSharing: boolean;
  isExpanded: boolean;
  participants: HuddleParticipant[];
  activeSpeakerUserId?: string;
  screenSharerUserId?: string;
}

interface HuddleContextType {
  activeHuddle: ActiveHuddle | null;
  isInHuddle: boolean;
  isConnecting: boolean;
  startOrJoinHuddle: (channelId: string, workspaceId: string, channelTitle?: string) => Promise<void>;
  leaveHuddle: () => Promise<void>;
  toggleMute: () => Promise<void>;
  toggleCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  expandHuddle: () => void;
  minimizeHuddle: () => void;
  remoteUsers: IAgoraRTCRemoteUser[];
}

const HuddleContext = createContext<HuddleContextType | undefined>(undefined);

export const HuddleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { socket } = useSocket();

  const [activeHuddle, setActiveHuddle] = useState<ActiveHuddle | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [remoteUsers, setRemoteUsers] = useState<IAgoraRTCRemoteUser[]>([]);

  // Refs to avoid stale closures in event listeners
  const activeHuddleRef = useRef<ActiveHuddle | null>(null);
  useEffect(() => {
    activeHuddleRef.current = activeHuddle;
  }, [activeHuddle]);

  // Cleanup Agora on unmount
  useEffect(() => {
    return () => {
      agoraService.leave().catch(() => {});
    };
  }, []);

  // Subscribe to Agora RTC events
  useEffect(() => {
    const unsubscribe = agoraService.subscribeEvents((event, data) => {
      setRemoteUsers(agoraService.getRemoteUsers());

      if (event === "volume-indicator" && Array.isArray(data)) {
        // Find loudest speaker with level > 15
        const loudest = data.reduce<{ uid: UID; level: number } | null>(
          (prev, curr) => (!prev || curr.level > prev.level ? curr : prev),
          null,
        );

        if (loudest && loudest.level > 15 && activeHuddleRef.current) {
          // Find matching participant
          const speaker = activeHuddleRef.current.participants.find(
            (p) => p.agoraUid === Number(loudest.uid),
          );
          if (speaker) {
            setActiveHuddle((prev) =>
              prev ? { ...prev, activeSpeakerUserId: speaker.userId } : null,
            );
          }
        }
      }

      if (event === "screenshare-ended") {
        setActiveHuddle((prev) =>
          prev
            ? {
                ...prev,
                isScreenSharing: false,
                screenSharerUserId:
                  prev.screenSharerUserId === user?.id ? undefined : prev.screenSharerUserId,
              }
            : null,
        );
        if (socket && activeHuddleRef.current) {
          socket.emit("meeting:media-toggle", {
            meetingId: activeHuddleRef.current.meetingId,
            channelId: activeHuddleRef.current.channelId,
            type: "screen",
            enabled: false,
          });
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [socket, user]);

  // Subscribe to Socket.IO channel room events for huddle synchronization
  useEffect(() => {
    if (!socket) return;

    const handleParticipantJoined = (data: {
      meetingId: string;
      channelId: string;
      participant: any;
    }) => {
      if (!activeHuddleRef.current || activeHuddleRef.current.meetingId !== data.meetingId) return;

      const pUser = data.participant.user;
      setActiveHuddle((prev) => {
        if (!prev) return null;
        const exists = prev.participants.some((p) => p.userId === pUser.id);
        if (exists) return prev;

        const newParticipant: HuddleParticipant = {
          id: data.participant.id,
          userId: pUser.id,
          displayName: pUser.displayName || "Teammate",
          avatarUrl: pUser.avatarUrl,
          role: data.participant.role || "PARTICIPANT",
          isMuted: false,
          isVideoEnabled: false,
          isScreenSharing: false,
          isSpeaking: false,
        };

        return {
          ...prev,
          participants: [...prev.participants, newParticipant],
        };
      });
    };

    const handleParticipantLeft = (data: {
      meetingId: string;
      channelId: string;
      userId: string;
      remainingParticipants: number;
    }) => {
      if (!activeHuddleRef.current || activeHuddleRef.current.meetingId !== data.meetingId) return;

      if (data.userId === user?.id) {
        // Current user left
        agoraService.leave().catch(() => {});
        setActiveHuddle(null);
        return;
      }

      setActiveHuddle((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          participants: prev.participants.filter((p) => p.userId !== data.userId),
          activeSpeakerUserId:
            prev.activeSpeakerUserId === data.userId ? undefined : prev.activeSpeakerUserId,
          screenSharerUserId:
            prev.screenSharerUserId === data.userId ? undefined : prev.screenSharerUserId,
        };
      });
    };

    const handleHuddleEnded = (data: { meetingId: string; channelId: string }) => {
      if (activeHuddleRef.current && activeHuddleRef.current.meetingId === data.meetingId) {
        agoraService.leave().catch(() => {});
        setActiveHuddle(null);
      }
    };

    const handleParticipantMedia = (data: {
      meetingId: string;
      channelId: string;
      userId: string;
      type: "audio" | "video" | "screen";
      enabled: boolean;
    }) => {
      if (!activeHuddleRef.current || activeHuddleRef.current.meetingId !== data.meetingId) return;

      setActiveHuddle((prev) => {
        if (!prev) return null;
        const updated = prev.participants.map((p) => {
          if (p.userId !== data.userId) return p;
          if (data.type === "audio") return { ...p, isMuted: !data.enabled };
          if (data.type === "video") return { ...p, isVideoEnabled: data.enabled };
          if (data.type === "screen") return { ...p, isScreenSharing: data.enabled };
          return p;
        });

        let newScreenSharer = prev.screenSharerUserId;
        if (data.type === "screen") {
          newScreenSharer = data.enabled ? data.userId : undefined;
        }

        return {
          ...prev,
          participants: updated,
          screenSharerUserId: newScreenSharer,
        };
      });
    };

    socket.on("meeting:participant-joined", handleParticipantJoined);
    socket.on("meeting:participant-left", handleParticipantLeft);
    socket.on("meeting:huddle-ended", handleHuddleEnded);
    socket.on("meeting:participant-media", handleParticipantMedia);

    return () => {
      socket.off("meeting:participant-joined", handleParticipantJoined);
      socket.off("meeting:participant-left", handleParticipantLeft);
      socket.off("meeting:huddle-ended", handleHuddleEnded);
      socket.off("meeting:participant-media", handleParticipantMedia);
    };
  }, [socket, user]);

  /**
   * Start or join a channel huddle
   */
  const startOrJoinHuddle = useCallback(
    async (channelId: string, workspaceId: string, channelTitle?: string) => {
      if (!user) return;
      if (activeHuddleRef.current?.channelId === channelId) {
        // Already in this huddle, expand UI
        setActiveHuddle((prev) => (prev ? { ...prev, isExpanded: true } : null));
        return;
      }

      setIsConnecting(true);
      try {
        // 1. If currently in another huddle, leave it first
        if (activeHuddleRef.current) {
          await apiClient.leaveHuddle(activeHuddleRef.current.meetingId);
          await agoraService.leave();
          setActiveHuddle(null);
        }

        // 2. Call backend to start or join huddle
        const res = await apiClient.startOrJoinHuddle({ channelId, workspaceId });
        const { meeting, agora } = res;

        // 3. Connect to Agora RTC channel
        await agoraService.join({
          appId: agora.appId,
          channelName: agora.channelName,
          token: agora.token,
          uid: agora.uid,
          withVideo: false,
          onTokenExpiring: async () => {
            const tokenRes = await apiClient.getAgoraToken({
              channelName: agora.channelName,
            });
            return tokenRes.token;
          },
        });

        // 4. Construct initial participant list
        const initialParticipants: HuddleParticipant[] = [];

        // Add self
        initialParticipants.push({
          id: user.id,
          userId: user.id,
          displayName: user.displayName || "Me",
          avatarUrl: user.avatarUrl,
          role: meeting.hostId === user.id ? "HOST" : "PARTICIPANT",
          isMuted: false,
          isVideoEnabled: false,
          isScreenSharing: false,
          isSpeaking: false,
          agoraUid: agora.uid,
        });

        // Add existing participants if returned
        if (Array.isArray(meeting.participants)) {
          meeting.participants.forEach((p: any) => {
            if (p.userId !== user.id && p.leftAt === null && p.user) {
              initialParticipants.push({
                id: p.id,
                userId: p.user.id,
                displayName: p.user.displayName || "Teammate",
                avatarUrl: p.user.avatarUrl,
                role: p.role || "PARTICIPANT",
                isMuted: false,
                isVideoEnabled: false,
                isScreenSharing: false,
                isSpeaking: false,
              });
            }
          });
        }

        setActiveHuddle({
          meetingId: meeting.id,
          channelId,
          channelName: agora.channelName,
          channelTitle: channelTitle || `#channel`,
          workspaceId,
          hostId: meeting.hostId,
          isMuted: false,
          isVideoEnabled: false,
          isScreenSharing: false,
          isExpanded: false, // Start minimized as floating bar by default
          participants: initialParticipants,
        });
      } catch (err) {
        console.error("[HuddleContext] Failed to start/join huddle:", err);
        throw err;
      } finally {
        setIsConnecting(false);
      }
    },
    [user],
  );

  /**
   * Leave active huddle
   */
  const leaveHuddle = useCallback(async () => {
    const current = activeHuddleRef.current;
    if (!current) return;

    try {
      await apiClient.leaveHuddle(current.meetingId);
    } catch (err) {
      console.warn("[HuddleContext] Leave backend error:", err);
    }

    try {
      await agoraService.leave();
    } catch (err) {
      console.warn("[HuddleContext] Leave Agora error:", err);
    }

    setActiveHuddle(null);
    setRemoteUsers([]);
  }, []);

  /**
   * Toggle microphone mute / unmute
   */
  const toggleMute = useCallback(async () => {
    if (!activeHuddleRef.current) return;
    const nextMuted = !activeHuddleRef.current.isMuted;

    await agoraService.setAudioMuted(nextMuted);

    setActiveHuddle((prev) => (prev ? { ...prev, isMuted: nextMuted } : null));

    if (socket && activeHuddleRef.current) {
      socket.emit("meeting:media-toggle", {
        meetingId: activeHuddleRef.current.meetingId,
        channelId: activeHuddleRef.current.channelId,
        type: "audio",
        enabled: !nextMuted,
      });
    }
  }, [socket]);

  /**
   * Toggle camera on / off
   */
  const toggleCamera = useCallback(async () => {
    if (!activeHuddleRef.current) return;
    const nextVideo = !activeHuddleRef.current.isVideoEnabled;

    await agoraService.setVideoEnabled(nextVideo);

    setActiveHuddle((prev) => (prev ? { ...prev, isVideoEnabled: nextVideo } : null));

    if (socket && activeHuddleRef.current) {
      socket.emit("meeting:media-toggle", {
        meetingId: activeHuddleRef.current.meetingId,
        channelId: activeHuddleRef.current.channelId,
        type: "video",
        enabled: nextVideo,
      });
    }
  }, [socket]);

  /**
   * Toggle screen share on / off
   */
  const toggleScreenShare = useCallback(async () => {
    if (!activeHuddleRef.current || !user) return;
    const isSharing = activeHuddleRef.current.isScreenSharing;

    if (isSharing) {
      await agoraService.stopScreenShare();
      setActiveHuddle((prev) =>
        prev
          ? {
              ...prev,
              isScreenSharing: false,
              screenSharerUserId:
                prev.screenSharerUserId === user.id ? undefined : prev.screenSharerUserId,
            }
          : null,
      );

      if (socket && activeHuddleRef.current) {
        socket.emit("meeting:media-toggle", {
          meetingId: activeHuddleRef.current.meetingId,
          channelId: activeHuddleRef.current.channelId,
          type: "screen",
          enabled: false,
        });
      }
    } else {
      try {
        await agoraService.startScreenShare();
        setActiveHuddle((prev) =>
          prev
            ? {
                ...prev,
                isScreenSharing: true,
                screenSharerUserId: user.id,
              }
            : null,
        );

        if (socket && activeHuddleRef.current) {
          socket.emit("meeting:media-toggle", {
            meetingId: activeHuddleRef.current.meetingId,
            channelId: activeHuddleRef.current.channelId,
            type: "screen",
            enabled: true,
          });
        }
      } catch (err) {
        console.warn("[HuddleContext] Start screen share cancelled or failed:", err);
      }
    }
  }, [socket, user]);

  const expandHuddle = useCallback(() => {
    setActiveHuddle((prev) => (prev ? { ...prev, isExpanded: true } : null));
  }, []);

  const minimizeHuddle = useCallback(() => {
    setActiveHuddle((prev) => (prev ? { ...prev, isExpanded: false } : null));
  }, []);

  return (
    <HuddleContext.Provider
      value={{
        activeHuddle,
        isInHuddle: Boolean(activeHuddle),
        isConnecting,
        startOrJoinHuddle,
        leaveHuddle,
        toggleMute,
        toggleCamera,
        toggleScreenShare,
        expandHuddle,
        minimizeHuddle,
        remoteUsers,
      }}
    >
      {children}
    </HuddleContext.Provider>
  );
};

export const useHuddle = () => {
  const context = useContext(HuddleContext);
  if (!context) {
    throw new Error("useHuddle must be used within a HuddleProvider");
  }
  return context;
};
