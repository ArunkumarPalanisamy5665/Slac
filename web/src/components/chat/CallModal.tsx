"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Avatar } from "../ui/Avatar";
import { Mic, MicOff, Video, VideoOff, PhoneOff, Volume2, Sparkles, AlertCircle } from "lucide-react";
import { useSocket } from "../../context/SocketContext";
import { apiClient } from "../../lib/api-client";
import { agoraService } from "../../features/calls/services/agoraService";

export interface CallModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUserId?: string;
  partnerName: string;
  partnerAvatar?: string;
  conversationId?: string;
  isVideoDefault?: boolean;
  callId?: string;
  channelName?: string;
  incomingOffer?: any;
}

export const CallModal: React.FC<CallModalProps> = ({
  isOpen,
  onClose,
  targetUserId,
  partnerName,
  partnerAvatar,
  conversationId,
  isVideoDefault = false,
  callId: initialCallId,
  channelName: initialChannelName,
}) => {
  const {
    endCall,
    onCallAnswered,
    onCallEnded,
    onCallRejected,
  } = useSocket();

  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(isVideoDefault);
  const [status, setStatus] = useState<"connecting" | "ringing" | "connected" | "declined" | "ended">("connecting");
  const [callDuration, setCallDuration] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const activeCallIdRef = useRef<string | null>(initialCallId || null);
  const activeChannelRef = useRef<string | null>(initialChannelName || null);
  const isJoinedRef = useRef(false);
  const isJoiningRef = useRef(false);
  const onCloseRef = useRef(onClose);

  // Video container DOM references (Agora renders tracks into HTML elements)
  const remoteVideoContainerRef = useRef<HTMLDivElement>(null);
  const localVideoContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Keep state in sync with prop when opening
  useEffect(() => {
    if (isOpen) {
      setIsVideoEnabled(isVideoDefault);
      activeCallIdRef.current = initialCallId || null;
      activeChannelRef.current = initialChannelName || null;
    }
  }, [isOpen, isVideoDefault, initialCallId, initialChannelName]);

  // Duration timer
  useEffect(() => {
    if (status !== "connected") return;
    const interval = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [status]);

  const cleanup = useCallback(async () => {
    isJoiningRef.current = false;
    isJoinedRef.current = false;
    activeCallIdRef.current = null;
    activeChannelRef.current = null;
    setHasRemoteVideo(false);
    setCallDuration(0);
    setMediaError(null);
    try {
      await agoraService.leave();
    } catch (err) {
      console.warn("[CallModal] agoraService.leave error:", err);
    }
  }, []);

  // 30-second ringing timeout for caller
  useEffect(() => {
    if (status !== "ringing") return;
    const ringTimeout = setTimeout(async () => {
      setStatus("declined");
      setMediaError("No answer from recipient");
      const callId = activeCallIdRef.current;
      if (callId) {
        try {
          await apiClient.endCall(callId, "no_answer");
        } catch {}
      }
      setTimeout(() => {
        cleanup();
        onCloseRef.current();
      }, 2500);
    }, 30000);

    return () => clearTimeout(ringTimeout);
  }, [status, cleanup]);

  const handleHangup = useCallback(async () => {
    const callId = activeCallIdRef.current;
    if (callId) {
      try {
        await apiClient.endCall(callId, "ended");
      } catch (err) {
        console.warn("[CallModal] apiClient.endCall error:", err);
      }
    }
    if (targetUserId) {
      endCall({ targetUserId, conversationId });
    }
    await cleanup();
    onClose();
  }, [targetUserId, conversationId, endCall, cleanup, onClose]);

  // Handle Local and Remote Video Rendering into Containers
  useEffect(() => {
    if (hasRemoteVideo && remoteVideoContainerRef.current) {
      agoraService.playRemoteVideo(remoteVideoContainerRef.current);
    }
  }, [hasRemoteVideo]);

  useEffect(() => {
    if (isVideoEnabled && localVideoContainerRef.current) {
      agoraService.playLocalVideo(localVideoContainerRef.current);
    }
  }, [isVideoEnabled]);

  // Agora Lifecycle Setup
  useEffect(() => {
    if (!isOpen) {
      cleanup();
      return;
    }

    let isMounted = true;

    // 1. Listen to Agora Service Events
    const unsubAgora = agoraService.subscribeEvents((event, data) => {
      if (!isMounted) return;

      switch (event) {
        case "joined":
          setStatus("connected");
          break;

        case "local-video-published":
          if (isVideoEnabled && localVideoContainerRef.current) {
            agoraService.playLocalVideo(localVideoContainerRef.current);
          }
          break;

        case "user-published":
          if (data?.mediaType === "video") {
            setHasRemoteVideo(true);
          }
          setStatus("connected");
          break;

        case "user-unpublished":
          if (data?.mediaType === "video") {
            setHasRemoteVideo(false);
          }
          break;

        case "user-joined":
          setStatus("connected");
          break;

        case "connection-changed":
          if (data?.curState === "CONNECTED") {
            setStatus("connected");
          }
          break;
      }
    });

    // 2. Listen to Socket.IO Signaling Lifecycle Events
    const unsubAnswer = onCallAnswered(() => {
      if (isMounted) setStatus("connected");
    });

    const unsubEnded = onCallEnded(() => {
      if (isMounted) {
        setStatus("ended");
        setTimeout(() => {
          if (isMounted) {
            cleanup();
            onCloseRef.current();
          }
        }, 1200);
      }
    });

    const unsubRejected = onCallRejected(() => {
      if (isMounted) {
        setStatus("declined");
        setTimeout(() => {
          if (isMounted) {
            cleanup();
            onCloseRef.current();
          }
        }, 1800);
      }
    });

    // Check immediately if remote users already joined Agora
    const existingUsers = agoraService.getRemoteUsers();
    if (existingUsers.length > 0) {
      setStatus("connected");
      if (existingUsers.some((u) => u.hasVideo)) {
        setHasRemoteVideo(true);
      }
    }

    async function initializeAgoraCall() {
      if (isJoinedRef.current || isJoiningRef.current) return;
      isJoiningRef.current = true;

      try {
        setMediaError(null);

        // Callee flow (accepting an incoming call)
        if (initialCallId) {
          if (isMounted) setStatus("connecting");
          let acceptRes: any;
          try {
            acceptRes = await apiClient.acceptCall(initialCallId);
          } catch (err: any) {
            const channel = initialChannelName || activeChannelRef.current;
            if (err?.message?.includes("ACCEPTED") && channel) {
              const tokRes = await apiClient.getAgoraToken({ channelName: channel });
              acceptRes = { agora: tokRes, call: { id: initialCallId, channelName: channel } };
            } else {
              throw err;
            }
          }
          if (!isMounted) return;

          const agora = acceptRes?.agora || (acceptRes as any)?.data?.agora;
          const call = acceptRes?.call || (acceptRes as any)?.data?.call;
          if (!agora) throw new Error("Agora RTC configuration not returned by server");

          activeCallIdRef.current = call?.id || initialCallId;
          activeChannelRef.current = agora.channelName;

          await agoraService.join({
            appId: agora.appId,
            channelName: agora.channelName,
            token: agora.token,
            uid: agora.uid,
            withVideo: isVideoDefault,
            onTokenExpiring: async () => {
              const res = await apiClient.getAgoraToken({ channelName: agora.channelName });
              return res.token;
            },
          });

          isJoinedRef.current = true;
          if (isMounted) {
            setStatus("connected");
            const remotes = agoraService.getRemoteUsers();
            if (remotes.some((u) => u.hasVideo)) {
              setHasRemoteVideo(true);
            }
          }
        }
        // Caller flow (initiating an outgoing call)
        else if (targetUserId) {
          if (isMounted) setStatus("ringing");

          const initRes = await apiClient.initiateCall({
            receiverId: targetUserId,
            conversationId,
            callType: isVideoDefault ? "VIDEO" : "AUDIO",
          });
          if (!isMounted) return;

          if ((initRes as any)?.isBusy) {
            setMediaError((initRes as any)?.message || "User is currently busy in another call");
            setStatus("declined");
            setTimeout(() => {
              if (isMounted) {
                cleanup();
                onCloseRef.current();
              }
            }, 2500);
            return;
          }

          const agora = initRes?.agora || (initRes as any)?.data?.agora;
          const call = initRes?.call || (initRes as any)?.data?.call;
          if (!agora) throw new Error("Agora RTC configuration not returned by server");

          activeCallIdRef.current = call?.id;
          activeChannelRef.current = agora.channelName;

          await agoraService.join({
            appId: agora.appId,
            channelName: agora.channelName,
            token: agora.token,
            uid: agora.uid,
            withVideo: isVideoDefault,
            onTokenExpiring: async () => {
              const res = await apiClient.getAgoraToken({ channelName: agora.channelName });
              return res.token;
            },
          });

          isJoinedRef.current = true;
          if (isMounted) {
            const remotes = agoraService.getRemoteUsers();
            if (remotes.length > 0) {
              setStatus("connected");
              if (remotes.some((u) => u.hasVideo)) {
                setHasRemoteVideo(true);
              }
            }
          }
        }
      } catch (err: any) {
        console.error("[CallModal] Agora call setup error:", err);
        if (isMounted) {
          const msg = err?.message || "";
          if (msg.includes("Permission") || msg.includes("permission") || msg.includes("NotAllowedError")) {
            setMediaError("Microphone or camera permission denied. Please allow access in browser.");
          } else {
            setMediaError("Unable to establish call. Please check your connection.");
          }
        }
      }
    }

    initializeAgoraCall();

    return () => {
      isMounted = false;
      unsubAgora();
      unsubAnswer();
      unsubEnded();
      unsubRejected();
      cleanup();
    };
  }, [
    isOpen,
    initialCallId,
    targetUserId,
    conversationId,
    isVideoDefault,
    onCallAnswered,
    onCallEnded,
    onCallRejected,
    cleanup,
  ]);

  if (!isOpen) return null;

  const toggleMute = async () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    try {
      await agoraService.setAudioMuted(nextMuted);
    } catch (err) {
      console.error("[CallModal] Failed to toggle mute:", err);
    }
  };

  const toggleVideo = async () => {
    const nextVideo = !isVideoEnabled;
    setIsVideoEnabled(nextVideo);
    try {
      await agoraService.setVideoEnabled(nextVideo);
    } catch (err: any) {
      console.error("[CallModal] Failed to toggle camera:", err);
      setIsVideoEnabled(false);
      setMediaError("Camera permission denied. Please allow camera access.");
    }
  };

  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins}:${s < 10 ? "0" : ""}${s}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className={`w-full ${
          isVideoEnabled || hasRemoteVideo ? "max-w-3xl" : "max-w-sm"
        } bg-slate-900 border border-slate-800 rounded-3xl p-6 text-white text-center shadow-2xl relative overflow-hidden transition-all duration-300`}
      >
        {/* Unified Video Stage */}
        {(isVideoEnabled || hasRemoteVideo) && (
          <div className="relative w-full h-80 md:h-[420px] rounded-2xl overflow-hidden mb-4 bg-slate-950 shadow-inner">
            {/* Remote Video Canvas (visible when remote video arrives) */}
            <div
              ref={remoteVideoContainerRef}
              className={`w-full h-full ${hasRemoteVideo ? "block" : "hidden"}`}
            />

            {/* Stage Placeholder when remote video is not present and local camera is disabled/unavailable */}
            {!hasRemoteVideo && (!agoraService.hasCameraTrack() || !isVideoEnabled) && (
              <div className="w-full h-full relative bg-slate-950 flex flex-col items-center justify-center gap-3">
                <Avatar name={partnerName} size="xl" className="w-20 h-20 text-2xl border-4 border-slate-700" />
                <p className="text-xs text-slate-400 font-medium">Camera in use or denied in this window • Audio active</p>
              </div>
            )}

            {/* Persistent Local Video Canvas: Full stage when solo, PIP top-right corner when remote video active */}
            <div
              ref={localVideoContainerRef}
              className={`transition-all duration-300 scale-x-[-1] ${
                hasRemoteVideo
                  ? "absolute top-4 right-4 z-20 w-32 h-24 md:w-40 md:h-28 rounded-xl overflow-hidden border-2 border-slate-700 bg-black shadow-2xl"
                  : "w-full h-full rounded-2xl overflow-hidden"
              } ${isVideoEnabled && agoraService.hasCameraTrack() ? "block" : "hidden"}`}
            />

            {/* Bottom Status Overlay Bar */}
            <div className="absolute bottom-4 left-4 right-4 z-30 flex items-center justify-between p-3 rounded-xl bg-black/60 backdrop-blur-sm">
              <div className="flex items-center gap-2.5 text-left">
                <Avatar name={partnerName} src={partnerAvatar} size="sm" />
                <div>
                  <p className="text-xs font-bold text-white">{partnerName}</p>
                  <p className="text-[10px] text-slate-300 flex items-center gap-1">
                    {status === "connected" ? (
                      <>
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span className="text-emerald-300 font-semibold">
                          In Call • {formatDuration(callDuration)}
                        </span>
                      </>
                    ) : status === "ringing" ? (
                      <>
                        <Sparkles className="w-2.5 h-2.5 text-blue-400 animate-spin" />
                        Ringing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-2.5 h-2.5 text-blue-400 animate-spin" />
                        Connecting Agora RTC...
                      </>
                    )}
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/80 text-white">
                {agoraService.hasCameraTrack() ? "You (Camera On)" : "You (Camera Muted)"}
              </span>
            </div>
          </div>
        )}

        {/* Audio-Only Mode Display */}
        {!isVideoEnabled && !hasRemoteVideo && (
          <>
            {/* Animated Glow Rings when connecting/ringing */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
              <div className="w-72 h-72 rounded-full border border-blue-500 animate-ping" />
            </div>

            {/* Partner Info */}
            <div className="relative z-10 flex flex-col items-center gap-3 my-4">
              <div className="relative">
                <Avatar
                  name={partnerName}
                  src={partnerAvatar}
                  size="xl"
                  className="w-20 h-20 text-2xl shadow-xl ring-4 ring-slate-800"
                />
                <span className="absolute bottom-0 right-0 w-6 h-6 rounded-full border-2 border-slate-900 bg-emerald-500 flex items-center justify-center shadow">
                  <Volume2 className="w-3 h-3 text-white" />
                </span>
              </div>

              <div>
                <h3 className="text-xl font-bold truncate max-w-[260px] text-white">
                  {partnerName}
                </h3>
                <p className="text-xs text-slate-400 mt-1 capitalize font-medium flex items-center justify-center gap-1.5">
                  {status === "connected" ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      In Call • {formatDuration(callDuration)}
                    </>
                  ) : status === "declined" ? (
                    <span className="text-rose-400 font-semibold">Call Declined</span>
                  ) : status === "ended" ? (
                    <span className="text-slate-400 font-semibold">Call Ended</span>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3 text-blue-400 animate-spin" />
                      {status === "ringing" ? "Ringing..." : "Connecting Agora RTC..."}
                    </>
                  )}
                </p>
              </div>
            </div>
          </>
        )}

        {/* Error Notification if any */}
        {mediaError && (
          <div className="mx-auto max-w-sm mb-3 p-2.5 rounded-xl bg-amber-950/60 border border-amber-800/80 text-amber-200 text-xs flex items-center gap-2 text-left">
            <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>{mediaError}</span>
          </div>
        )}

        {/* Call Controls */}
        <div className="relative z-10 flex items-center justify-center gap-5 mt-4 pt-4 border-t border-slate-800">
          {/* Mute Button */}
          <button
            type="button"
            onClick={toggleMute}
            className={`p-3.5 rounded-full transition-all cursor-pointer shadow-md hover:scale-105 active:scale-95 ${
              isMuted
                ? "bg-rose-600 text-white"
                : "bg-slate-800 hover:bg-slate-700 text-slate-200"
            }`}
            title={isMuted ? "Unmute microphone" : "Mute microphone"}
          >
            {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Video Toggle Button */}
          <button
            type="button"
            onClick={toggleVideo}
            className={`p-3.5 rounded-full transition-all cursor-pointer shadow-md hover:scale-105 active:scale-95 ${
              isVideoEnabled
                ? "bg-emerald-600 text-white ring-2 ring-emerald-400/50"
                : "bg-slate-800 hover:bg-slate-700 text-slate-200"
            }`}
            title={isVideoEnabled ? "Turn off camera" : "Turn on camera"}
          >
            {isVideoEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>

          {/* End Call Button */}
          <button
            type="button"
            onClick={handleHangup}
            className="p-3.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-lg"
            title="End call"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
