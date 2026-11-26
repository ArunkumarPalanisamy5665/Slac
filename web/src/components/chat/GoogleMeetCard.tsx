"use client";

import React, { useState } from "react";
import { Video, Copy, Check, ExternalLink } from "lucide-react";

interface GoogleMeetCardProps {
  url: string;
  isSender?: boolean;
}

export const GoogleMeetCard: React.FC<GoogleMeetCardProps> = ({ url, isSender = false }) => {
  const [copied, setCopied] = useState(false);

  // Extract or normalize meeting URL
  // If url is a custom slac link, direct to Google Meet new meeting or working meeting
  const meetCodeMatch = url.match(/meet\.google\.com\/([a-zA-Z0-9-]+)/);
  const rawCode = meetCodeMatch ? meetCodeMatch[1] : "";

  // Google Meet standard link: if it was a generated mock code, open https://meet.google.com/new which creates a guaranteed real Google Meet
  const isCustomCode = rawCode.startsWith("slac-");
  const directMeetUrl = isCustomCode ? "https://meet.google.com/new" : url;
  const instantRoomUrl = `https://meet.jit.si/slac-meeting-${rawCode.replace(/[^a-zA-Z0-9]/g, "") || "room"}`;

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-[360px] sm:w-[400px] max-w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md p-4 transition-shadow duration-200 hover:shadow-lg">
      <div className="flex items-start gap-3.5">
        {/* Google Meet Camera Icon with signature 4-color palette */}
        <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-emerald-500 via-blue-500 to-amber-400 p-0.5 flex-shrink-0 shadow-sm">
          <div className="w-full h-full bg-white dark:bg-slate-900 rounded-[10px] flex items-center justify-center">
            <Video className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
          </div>
        </div>

        {/* Meeting Information */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
              Google Meet video call
            </h4>
            <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex-shrink-0">
              Live
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5 truncate">
            {url}
          </p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2 mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800">
        {/* Main Join Button */}
        <a
          href={directMeetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold whitespace-nowrap transition-colors shadow-sm hover:shadow cursor-pointer"
        >
          <Video className="w-3.5 h-3.5 flex-shrink-0" />
          <span>Join Google Meet</span>
          <ExternalLink className="w-3 h-3 opacity-75 flex-shrink-0" />
        </a>

        {/* Fallback Instant Zero-Setup Room Button */}
        <a
          href={instantRoomUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex-shrink-0"
          title="Join instant in-browser video room (No Google login required)"
        >
          <span>Instant Room</span>
        </a>

        {/* Copy Link Button */}
        <button
          type="button"
          onClick={handleCopy}
          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer flex-shrink-0"
          title="Copy meeting link"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
