"use client";

import React from "react";
import {
  Headphones,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  Maximize2,
  PhoneOff,
  Users,
} from "lucide-react";
import { useHuddle } from "../../context/HuddleContext";
import { Avatar } from "../ui/Avatar";

export const FloatingHuddleBar: React.FC = () => {
  const {
    activeHuddle,
    leaveHuddle,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    expandHuddle,
  } = useHuddle();

  if (!activeHuddle || activeHuddle.isExpanded) {
    return null;
  }

  const {
    channelTitle = "#channel",
    participants,
    isMuted,
    isVideoEnabled,
    isScreenSharing,
    activeSpeakerUserId,
  } = activeHuddle;

  return (
    <div className="fixed bottom-5 right-5 z-40 max-w-xl animate-in slide-in-from-bottom-5 duration-200">
      <div className="bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-purple-500/30 flex items-center gap-3">
        {/* Left: Indicator & Channel */}
        <div
          onClick={expandHuddle}
          className="flex items-center gap-2.5 cursor-pointer hover:opacity-90 transition-opacity"
          title="Click to expand full huddle view"
        >
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center flex-shrink-0 shadow-sm relative">
            <Headphones className="w-4 h-4 text-white" />
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 border-2 border-slate-900 rounded-full animate-pulse" />
          </div>

          <div className="min-w-0 pr-1">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-xs tracking-wide uppercase text-purple-300">
                Huddle
              </span>
              <span className="text-slate-400 text-xs">•</span>
              <span className="font-semibold text-xs text-white truncate max-w-[110px]">
                {channelTitle}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 flex items-center gap-1">
              <Users className="w-3 h-3 text-slate-400" />
              <span>{participants.length} in huddle</span>
            </p>
          </div>
        </div>

        {/* Middle: Participant Avatars with Active Speaker Pulse */}
        <div className="hidden sm:flex items-center gap-1.5 px-2 border-l border-slate-700/60">
          <div className="flex -space-x-1.5 items-center">
            {participants.slice(0, 4).map((p) => {
              const isSpeaking = activeSpeakerUserId === p.userId;
              return (
                <div key={p.id} className="relative">
                  <Avatar
                    name={p.displayName}
                    src={p.avatarUrl || undefined}
                    size="sm"
                    className={`w-6 h-6 border-2 transition-all ${
                      isSpeaking
                        ? "border-emerald-400 ring-2 ring-emerald-400/50 scale-105"
                        : "border-slate-900"
                    }`}
                  />
                </div>
              );
            })}
            {participants.length > 4 && (
              <span className="w-6 h-6 rounded-full bg-slate-800 text-[10px] font-bold text-slate-300 flex items-center justify-center border-2 border-slate-900">
                +{participants.length - 4}
              </span>
            )}
          </div>

          {/* Audio Waveform Indicator */}
          <div className="flex items-end gap-0.5 h-3.5 px-1">
            <span className="w-0.5 h-2 bg-emerald-400 rounded-full animate-bounce" />
            <span className="w-0.5 h-3.5 bg-emerald-400 rounded-full animate-bounce [animation-delay:0.15s]" />
            <span className="w-0.5 h-2.5 bg-emerald-400 rounded-full animate-bounce [animation-delay:0.3s]" />
          </div>
        </div>

        {/* Right: Quick Controls */}
        <div className="flex items-center gap-1.5 pl-1 border-l border-slate-700/60">
          {/* Mute Toggle */}
          <button
            type="button"
            onClick={toggleMute}
            className={`p-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isMuted
                ? "bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 border border-rose-500/40"
                : "bg-slate-800 hover:bg-slate-700 text-slate-200"
            }`}
            title={isMuted ? "Unmute microphone" : "Mute microphone"}
          >
            {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>

          {/* Camera Toggle */}
          <button
            type="button"
            onClick={toggleCamera}
            className={`p-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isVideoEnabled
                ? "bg-purple-600 text-white hover:bg-purple-700"
                : "bg-slate-800 hover:bg-slate-700 text-slate-400"
            }`}
            title={isVideoEnabled ? "Turn camera off" : "Turn camera on"}
          >
            {isVideoEnabled ? (
              <Video className="w-3.5 h-3.5" />
            ) : (
              <VideoOff className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Screen Share Toggle */}
          <button
            type="button"
            onClick={toggleScreenShare}
            className={`hidden md:flex p-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isScreenSharing
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "bg-slate-800 hover:bg-slate-700 text-slate-400"
            }`}
            title={isScreenSharing ? "Stop sharing screen" : "Share screen"}
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>

          {/* Expand Modal */}
          <button
            type="button"
            onClick={expandHuddle}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
            title="Expand to full video grid"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          {/* Leave Button */}
          <button
            type="button"
            onClick={leaveHuddle}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer shadow-sm ml-1"
            title="Leave Huddle"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </div>
    </div>
  );
};
