"use client";

import React, { useState, useRef, useEffect } from "react";
import { Phone, ChevronDown, Video, Headphones } from "lucide-react";

interface CallDropdownProps {
  partnerName?: string;
  onStartCall: (isVideo?: boolean) => void;
  onSendMeetLink: () => void;
  onStartHuddle: () => void;
  isHuddleActive?: boolean;
}

export const CallDropdown: React.FC<CallDropdownProps> = ({
  partnerName = "teammate",
  onStartCall,
  onSendMeetLink,
  onStartHuddle,
  isHuddleActive = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative inline-flex items-center" ref={dropdownRef}>
      {/* Split Button matching Image 2 */}
      <div className="inline-flex items-center rounded-lg border border-blue-200 dark:border-blue-900/60 overflow-hidden shadow-2xs">
        {/* Direct Audio Call Button */}
        <button
          type="button"
          onClick={() => onStartCall(false)}
          className="flex items-center justify-center p-2 sm:px-2.5 sm:py-1.5 bg-blue-50/70 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
          title={`Call ${partnerName}`}
        >
          <Phone className="w-4 h-4" />
        </button>

        {/* Dropdown Chevron Trigger */}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`flex items-center justify-center p-2 sm:px-1.5 sm:py-1.5 border-l border-blue-200 dark:border-blue-900/60 transition-colors cursor-pointer ${
            isOpen
              ? "bg-blue-200 dark:bg-blue-800 text-blue-900 dark:text-white"
              : "bg-blue-100/80 hover:bg-blue-200 dark:bg-blue-900/40 dark:hover:bg-blue-800/60 text-blue-800 dark:text-blue-200"
          }`}
          title="More call options"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {/* Dropdown Menu matching Image 2 */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-1.5 w-64 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
          {/* Audio Call */}
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onStartCall(false);
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors cursor-pointer group"
          >
            <Phone className="w-4 h-4 text-blue-600 transition-colors flex-shrink-0" />
            <span className="truncate">Audio call {partnerName}</span>
          </button>

          {/* Video Call */}
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onStartCall(true);
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors cursor-pointer group"
          >
            <Video className="w-4 h-4 text-emerald-600 transition-colors flex-shrink-0" />
            <span className="truncate">Video call {partnerName}</span>
          </button>

          {/* Send Meet Link */}
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onSendMeetLink();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors cursor-pointer group"
          >
            <div className="w-4 h-4 rounded bg-gradient-to-tr from-emerald-500 via-blue-500 to-amber-400 p-0.5 flex items-center justify-center flex-shrink-0">
              <Video className="w-2.5 h-2.5 text-white" />
            </div>
            <span className="truncate">Send a Meet link</span>
          </button>

          {/* Audio Huddle */}
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onStartHuddle();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors cursor-pointer group"
          >
            <Headphones className="w-4 h-4 text-purple-600 transition-colors flex-shrink-0" />
            <span className="truncate">
              {isHuddleActive ? "View active huddle" : "Start a huddle"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
