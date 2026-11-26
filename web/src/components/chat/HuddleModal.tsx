"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  Minimize2,
  PhoneOff,
  Users,
  Shield,
  Crown,
  Volume2,
} from "lucide-react";
import { useHuddle, HuddleParticipant } from "../../context/HuddleContext";
import { useAuth } from "../../context/AuthContext";
import { agoraService } from "../../features/calls/services/agoraService";
import { Avatar } from "../ui/Avatar";

export const HuddleModal: React.FC = () => {
  const { user } = useAuth();
  const {
    activeHuddle,
    leaveHuddle,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    minimizeHuddle,
    remoteUsers,
  } = useHuddle();

  const [isParticipantsDrawerOpen, setIsParticipantsDrawerOpen] = useState(false);

  // References to video DOM containers
  const localVideoRef = useRef<HTMLDivElement | null>(null);
  const localScreenRef = useRef<HTMLDivElement | null>(null);

  const isOpen = Boolean(activeHuddle && activeHuddle.isExpanded);

  // Attach local video track when camera is turned on
  useEffect(() => {
    if (!isOpen || !activeHuddle) return;

    if (activeHuddle.isVideoEnabled && localVideoRef.current) {
      const timer = setTimeout(() => {
        if (localVideoRef.current) {
          agoraService.playLocalVideo(localVideoRef.current);
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, activeHuddle?.isVideoEnabled]);

  // Attach local screen track when screen sharing is enabled
  useEffect(() => {
    if (!isOpen || !activeHuddle) return;

    if (activeHuddle.isScreenSharing && localScreenRef.current) {
      const timer = setTimeout(() => {
        if (localScreenRef.current) {
          agoraService.playScreenTrack(localScreenRef.current);
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, activeHuddle?.isScreenSharing]);

  if (!isOpen || !activeHuddle) {
    return null;
  }

  const {
    channelTitle = "#channel",
    participants,
    isMuted,
    isVideoEnabled,
    isScreenSharing,
    activeSpeakerUserId,
    screenSharerUserId,
  } = activeHuddle;

  // Compute grid layout class based on participant count
  const participantCount = participants.length;
  let gridLayoutClass = "grid-cols-1";
  if (participantCount === 2) {
    gridLayoutClass = "grid-cols-1 sm:grid-cols-2";
  } else if (participantCount === 3 || participantCount === 4) {
    gridLayoutClass = "grid-cols-1 sm:grid-cols-2";
  } else if (participantCount > 4) {
    gridLayoutClass = "grid-cols-2 md:grid-cols-3";
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full h-full max-w-7xl max-h-[92vh] mx-auto p-4 sm:p-6 flex flex-col justify-between">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 rounded-2xl border border-slate-800 shadow-lg text-white">
          <div className="flex items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-emerald-400 animate-ping" />
            <div>
              <h2 className="font-bold text-sm sm:text-base tracking-wide flex items-center gap-2">
                <span>{channelTitle} Huddle</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-medium">
                  Live
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                {participants.length} {participants.length === 1 ? "person" : "people"} in room
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsParticipantsDrawerOpen(!isParticipantsDrawerOpen)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                isParticipantsDrawerOpen
                  ? "bg-purple-600 text-white"
                  : "bg-slate-800 hover:bg-slate-700 text-slate-200"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Participants ({participants.length})</span>
            </button>

            <button
              type="button"
              onClick={minimizeHuddle}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              title="Minimize to floating bar"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center: Stage / Multi-participant Video Grid */}
        <div className="relative flex-1 my-4 flex min-h-0 overflow-hidden gap-4">
          {/* Main Video Viewport */}
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto rounded-2xl">
            {/* Screen Share Stage (if active) */}
            {isScreenSharing && (
              <div className="relative w-full h-[60vh] bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden mb-3 shadow-2xl flex items-center justify-center">
                <div ref={localScreenRef} className="w-full h-full object-contain" />
                <div className="absolute top-3 left-3 bg-slate-900/90 text-white px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 border border-slate-700">
                  <Monitor className="w-3.5 h-3.5 text-emerald-400" />
                  <span>You are sharing your screen</span>
                </div>
              </div>
            )}

            {/* Participants Grid */}
            <div className={`grid ${gridLayoutClass} gap-3 sm:gap-4 flex-1 auto-rows-fr`}>
              {participants.map((p) => {
                const isSelf = p.userId === user?.id;
                const isSpeaking = activeSpeakerUserId === p.userId;

                return (
                  <div
                    key={p.id}
                    className={`relative rounded-2xl overflow-hidden bg-slate-900/90 border flex items-center justify-center transition-all min-h-[180px] sm:min-h-[220px] shadow-lg ${
                      isSpeaking
                        ? "border-emerald-400 ring-4 ring-emerald-400/30 scale-[1.01]"
                        : "border-slate-800"
                    }`}
                  >
                    {/* Video Stream Container */}
                    {isSelf ? (
                      isVideoEnabled ? (
                        <div
                          ref={localVideoRef}
                          className="w-full h-full object-cover scale-x-[-1]"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-3">
                          <Avatar
                            name={p.displayName}
                            src={p.avatarUrl || undefined}
                            size="lg"
                            className={`w-20 h-20 text-xl font-bold border-4 ${
                              isSpeaking
                                ? "border-emerald-400 animate-pulse shadow-emerald-500/50 shadow-lg"
                                : "border-slate-700"
                            }`}
                          />
                          <span className="text-xs text-slate-400 font-medium">Camera off</span>
                        </div>
                      )
                    ) : (
                      <RemoteParticipantTile
                        participant={p}
                        remoteUsers={remoteUsers}
                        isSpeaking={isSpeaking}
                      />
                    )}

                    {/* Bottom Participant Info Pill */}
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between px-3 py-1.5 bg-black/60 backdrop-blur-md rounded-xl text-white text-xs border border-white/10">
                      <div className="flex items-center gap-1.5 truncate">
                        {p.role === "HOST" && (
                          <Crown className="w-3 h-3 text-amber-400 flex-shrink-0" />
                        )}
                        <span className="font-semibold truncate">
                          {p.displayName} {isSelf ? "(You)" : ""}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isSpeaking && <Volume2 className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />}
                        {p.isMuted || (isSelf && isMuted) ? (
                          <MicOff className="w-3.5 h-3.5 text-rose-400" />
                        ) : (
                          <Mic className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Side Drawer: Participant List */}
          {isParticipantsDrawerOpen && (
            <div className="w-72 bg-slate-900/95 border border-slate-800 rounded-2xl p-4 flex flex-col text-white shadow-2xl animate-in slide-in-from-right duration-200">
              <h3 className="font-bold text-sm mb-3 flex items-center justify-between text-slate-200">
                <span>Room Participants</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
                  {participants.length}
                </span>
              </h3>

              <div className="flex-1 overflow-y-auto space-y-2">
                {participants.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between p-2 rounded-xl bg-slate-800/50 hover:bg-slate-800 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <Avatar
                        name={p.displayName}
                        src={p.avatarUrl || undefined}
                        size="sm"
                        className="w-8 h-8"
                      />
                      <div className="truncate">
                        <p className="text-xs font-semibold truncate text-white">
                          {p.displayName} {p.userId === user?.id ? "(You)" : ""}
                        </p>
                        <p className="text-[10px] text-slate-400 flex items-center gap-1">
                          {p.role === "HOST" ? (
                            <span className="text-amber-400 font-medium">Host</span>
                          ) : (
                            <span>Member</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {p.isMuted || (p.userId === user?.id && isMuted) ? (
                        <MicOff className="w-3.5 h-3.5 text-rose-400" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Control Bar */}
        <div className="flex items-center justify-center gap-3 px-6 py-3.5 bg-slate-900/95 rounded-2xl border border-slate-800 shadow-2xl text-white">
          {/* Mute Toggle */}
          <button
            type="button"
            onClick={toggleMute}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-xs transition-colors cursor-pointer ${
              isMuted
                ? "bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 border border-rose-500/40"
                : "bg-slate-800 hover:bg-slate-700 text-white"
            }`}
            title="Press M to mute/unmute"
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{isMuted ? "Unmute" : "Mute"}</span>
          </button>

          {/* Camera Toggle */}
          <button
            type="button"
            onClick={toggleCamera}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-xs transition-colors cursor-pointer ${
              isVideoEnabled
                ? "bg-purple-600 text-white hover:bg-purple-700 shadow-md"
                : "bg-slate-800 hover:bg-slate-700 text-slate-300"
            }`}
            title="Toggle Camera"
          >
            {isVideoEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            <span>{isVideoEnabled ? "Stop Video" : "Start Video"}</span>
          </button>

          {/* Screen Share Toggle */}
          <button
            type="button"
            onClick={toggleScreenShare}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-xs transition-colors cursor-pointer ${
              isScreenSharing
                ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-md"
                : "bg-slate-800 hover:bg-slate-700 text-slate-300"
            }`}
            title="Share Screen"
          >
            <Monitor className="w-4 h-4" />
            <span>{isScreenSharing ? "Stop Sharing" : "Share Screen"}</span>
          </button>

          {/* Leave Button */}
          <button
            type="button"
            onClick={leaveHuddle}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer shadow-lg ml-2"
            title="Leave Huddle"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Leave Huddle</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface RemoteParticipantTileProps {
  participant: HuddleParticipant;
  remoteUsers: any[];
  isSpeaking: boolean;
}

const RemoteParticipantTile: React.FC<RemoteParticipantTileProps> = ({
  participant,
  remoteUsers,
  isSpeaking,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Find matching Agora remote user
  const remoteUser = remoteUsers.find((u) => u.hasVideo && u.videoTrack);

  useEffect(() => {
    if (remoteUser && containerRef.current) {
      agoraService.playRemoteVideo(containerRef.current, remoteUser.uid);
    }
  }, [remoteUser]);

  if (remoteUser && remoteUser.hasVideo) {
    return <div ref={containerRef} className="w-full h-full object-cover" />;
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <Avatar
        name={participant.displayName}
        src={participant.avatarUrl || undefined}
        size="lg"
        className={`w-20 h-20 text-xl font-bold border-4 ${
          isSpeaking
            ? "border-emerald-400 animate-pulse shadow-emerald-500/50 shadow-lg"
            : "border-slate-700"
        }`}
      />
      <span className="text-xs text-slate-400 font-medium">Camera off</span>
    </div>
  );
};
