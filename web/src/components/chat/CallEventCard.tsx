"use client";

import React from "react";
import { Phone, PhoneMissed, Video, PhoneCall } from "lucide-react";

interface CallEventCardProps {
  content: string;
  createdAt?: string;
  onCallBack?: (isVideo: boolean) => void;
}

export const CallEventCard: React.FC<CallEventCardProps> = ({
  content,
  createdAt,
  onCallBack,
}) => {
  const isVideo = content.includes("video") || content.includes("Video") || content.includes("📹");
  const isMissed = content.includes("Missed") || content.includes("missed") || content.includes("📵");

  // Extract duration if present: e.g. "📞 Audio call ended • 1m 24s"
  const durationMatch = content.match(/•\s*(.*)$/);
  const durationText = durationMatch ? durationMatch[1].trim() : null;

  const titleText = isMissed
    ? isVideo
      ? "Missed Video Call"
      : "Missed Audio Call"
    : isVideo
    ? "Video Call Ended"
    : "Audio Call Ended";

  return (
    <div className="w-full max-w-[390px] min-w-[280px] sm:min-w-[340px] rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-4 shadow-xs hover:shadow-md transition-all">
      <div className="flex items-center justify-between gap-3 sm:gap-4">
        {/* Call Info Left */}
        <div className="flex items-center gap-3 min-w-0">
          {/* Status Icon */}
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 transition-transform ${
              isMissed
                ? "bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 border border-rose-200/90 dark:border-rose-900/70 ring-4 ring-rose-500/5"
                : isVideo
                ? "bg-sky-50 dark:bg-sky-950/70 text-[#0084ff] dark:text-sky-400 border border-sky-200/90 dark:border-sky-900/70 ring-4 ring-sky-500/5"
                : "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 border border-emerald-200/90 dark:border-emerald-900/70 ring-4 ring-emerald-500/5"
            }`}
          >
            {isMissed ? (
              <PhoneMissed className="w-5 h-5" />
            ) : isVideo ? (
              <Video className="w-5 h-5" />
            ) : (
              <Phone className="w-5 h-5" />
            )}
          </div>

          {/* Details */}
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap leading-snug">
              {titleText}
            </h4>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap">
              {isMissed
                ? "No answer"
                : durationText
                ? `Duration: ${durationText}`
                : "Call completed"}
            </p>
          </div>
        </div>

        {/* Quick Call Back Action */}
        {onCallBack && (
          <button
            type="button"
            onClick={() => onCallBack(isVideo)}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-[#4A154B] hover:text-white dark:hover:bg-purple-600 dark:hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer shadow-2xs active:scale-95 flex-shrink-0 group/call"
            title={isVideo ? "Call back with video" : "Call back with audio"}
          >
            <PhoneCall className="w-3.5 h-3.5 text-[#4A154B] dark:text-purple-400 group-hover/call:text-white transition-colors" />
            <span className="whitespace-nowrap">Call back</span>
          </button>
        )}
      </div>
    </div>
  );
};
