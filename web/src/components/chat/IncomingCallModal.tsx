"use client";

import React, { useEffect, useRef } from "react";
import { Phone, PhoneOff, Video, Volume2 } from "lucide-react";
import { useSocket, IncomingCallData } from "../../context/SocketContext";
import { Avatar } from "../ui/Avatar";
import { apiClient } from "../../lib/api-client";

interface IncomingCallModalProps {
  onAccept: (call: IncomingCallData) => void;
}

export const IncomingCallModal: React.FC<IncomingCallModalProps> = ({ onAccept }) => {
  const { incomingCall, rejectCall, clearIncomingCall } = useSocket();
  const audioContextRef = useRef<AudioContext | null>(null);

  // Play gentle ringing chime using Web Audio API
  useEffect(() => {
    if (!incomingCall) return;

    let isPlaying = true;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;

        const playRing = () => {
          if (!isPlaying || ctx.state === "closed") return;
          try {
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();

            osc1.frequency.value = 440; // A4
            osc2.frequency.value = 480; // Harmonic ring
            gain.gain.value = 0.08;

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);

            osc1.start();
            osc2.start();

            setTimeout(() => {
              try {
                gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.1);
                osc1.stop(ctx.currentTime + 0.1);
                osc2.stop(ctx.currentTime + 0.1);
              } catch {}
            }, 1200);
          } catch {}
        };

        playRing();
        const interval = setInterval(playRing, 3000);
        return () => {
          isPlaying = false;
          clearInterval(interval);
          try {
            ctx.close();
          } catch {}
        };
      }
    } catch {}
  }, [incomingCall]);

  // Auto-dismiss unanswered incoming call after 35 seconds
  useEffect(() => {
    if (!incomingCall) return;
    const timeout = setTimeout(() => {
      clearIncomingCall();
    }, 35000);
    return () => clearTimeout(timeout);
  }, [incomingCall, clearIncomingCall]);

  if (!incomingCall) return null;

  const handleDecline = async () => {
    if (incomingCall.callId) {
      try {
        await apiClient.rejectCall(incomingCall.callId, "declined");
      } catch (err) {
        console.warn("[IncomingCall] Backend rejectCall failed:", err);
      }
    }
    rejectCall({
      callerId: incomingCall.callerId,
      conversationId: incomingCall.conversationId,
    });
    clearIncomingCall();
  };

  const handleAccept = () => {
    onAccept(incomingCall);
    clearIncomingCall();
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-700 text-white shadow-2xl p-6 text-center relative overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Pulsing Ring Background */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
          <div className="w-56 h-56 rounded-full border border-emerald-400 animate-ping" />
        </div>

        {/* Caller Avatar */}
        <div className="relative z-10 flex flex-col items-center gap-3 my-2">
          <div className="relative">
            <Avatar
              name={incomingCall.callerName}
              src={incomingCall.callerAvatar}
              size="xl"
              className="w-20 h-20 text-2xl shadow-xl ring-4 ring-emerald-500/40"
            />
            <span className="absolute bottom-0 right-0 w-6 h-6 rounded-full border-2 border-slate-900 bg-emerald-500 flex items-center justify-center shadow">
              {incomingCall.isVideo ? (
                <Video className="w-3 h-3 text-white" />
              ) : (
                <Volume2 className="w-3 h-3 text-white" />
              )}
            </span>
          </div>

          <div>
            <h3 className="text-xl font-bold truncate max-w-[260px] text-white">
              {incomingCall.callerName}
            </h3>
            <p className="text-xs text-emerald-400 font-semibold mt-1 flex items-center justify-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Incoming {incomingCall.isVideo ? "Video" : "Audio"} Call...
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="relative z-10 flex items-center justify-center gap-6 mt-8 pt-4 border-t border-slate-800">
          {/* Decline Button */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={handleDecline}
              className="p-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer shadow-lg"
              title="Decline"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <span className="text-[11px] text-slate-400 font-medium">Decline</span>
          </div>

          {/* Accept Button */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={handleAccept}
              className="p-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer shadow-lg animate-bounce"
              title="Accept call"
            >
              <Phone className="w-6 h-6" />
            </button>
            <span className="text-[11px] text-emerald-400 font-medium">Accept</span>
          </div>
        </div>
      </div>
    </div>
  );
};
