"use client";

import React, { useState } from "react";
import { Headphones, Mic, MicOff, PhoneOff, Users } from "lucide-react";
import { Avatar } from "../ui/Avatar";
import { useAuth } from "../../context/AuthContext";

interface HuddleBarProps {
  partnerName?: string;
  onLeave: () => void;
}

export const HuddleBar: React.FC<HuddleBarProps> = ({ partnerName = "Teammate", onLeave }) => {
  const { user } = useAuth();
  const [isMuted, setIsMuted] = useState(false);

  return (
    <div className="bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 text-white px-4 py-2.5 flex items-center justify-between shadow-md z-10 flex-shrink-0">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0 animate-pulse">
          <Headphones className="w-4 h-4 text-white" />
        </div>

        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs tracking-wide uppercase">Live Huddle</span>
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          </div>
          <p className="text-[11px] text-purple-200">
            Speaking with {partnerName}
          </p>
        </div>
      </div>

      {/* Participants + Live Waveform */}
      <div className="hidden sm:flex items-center gap-2">
        <div className="flex -space-x-1.5 items-center">
          <Avatar name={user?.displayName || "Me"} size="sm" className="w-6 h-6 border-2 border-purple-800" />
          <Avatar name={partnerName} size="sm" className="w-6 h-6 border-2 border-purple-800" />
        </div>

        <div className="flex items-end gap-0.5 h-4 px-2">
          <span className="w-0.5 h-2 bg-emerald-300 rounded-full animate-bounce" />
          <span className="w-0.5 h-4 bg-emerald-300 rounded-full animate-bounce [animation-delay:0.15s]" />
          <span className="w-0.5 h-3 bg-emerald-300 rounded-full animate-bounce [animation-delay:0.3s]" />
          <span className="w-0.5 h-2 bg-emerald-300 rounded-full animate-bounce [animation-delay:0.45s]" />
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setIsMuted(!isMuted)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            isMuted ? "bg-rose-500 hover:bg-rose-600 text-white" : "bg-white/20 hover:bg-white/30 text-white"
          }`}
        >
          {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span>{isMuted ? "Unmute" : "Mute"}</span>
        </button>

        <button
          type="button"
          onClick={onLeave}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer shadow-xs"
        >
          <PhoneOff className="w-3.5 h-3.5" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
};
