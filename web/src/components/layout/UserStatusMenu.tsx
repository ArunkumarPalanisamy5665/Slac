"use client";

import React, { useState, useRef, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import {
  ChevronDown,
  X,
  Clock,
  Edit2,
  Check,
  Smile,
} from "lucide-react";

const DURATION_CHOICES = [
  { label: "30 minutes", minutes: 30 },
  { label: "1 hour", minutes: 60 },
  { label: "4 hours", minutes: 240 },
  { label: "Today", minutes: 720 },
  { label: "Don't clear", minutes: 0 },
];

export const UserStatusMenu: React.FC = () => {
  const { user } = useAuth();
  const { userStatuses, updateUserStatus } = useSocket();

  const [isOpen, setIsOpen] = useState(false);
  const [isEditingCustom, setIsEditingCustom] = useState(false);
  const [customText, setCustomText] = useState("");
  const [customEmoji, setCustomEmoji] = useState("💬");
  const [selectedDuration, setSelectedDuration] = useState<number>(240); // Default to 4 hours as requested
  const menuRef = useRef<HTMLDivElement>(null);

  const myStatus = user ? userStatuses[user.id] : undefined;
  const currentStatusText =
    myStatus?.statusText !== undefined
      ? myStatus.statusText
      : user?.statusText || "";
  const currentPresence = myStatus?.presence || "ONLINE";

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsEditingCustom(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const [currentTime, setCurrentTime] = useState(() => Date.now());

  useEffect(() => {
    if (isOpen) {
      setCurrentTime(Date.now());
    }
  }, [isOpen]);

  const getExpiryString = (minutes: number) => {
    if (!minutes || minutes <= 0) return "";
    const d = new Date(currentTime + minutes * 60 * 1000);
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };

  const handleReturnToActive = async () => {
    await updateUserStatus("", "ONLINE", 0);
    setIsOpen(false);
    setIsEditingCustom(false);
  };

  const handleSetPresence = async (presence: "ONLINE" | "AWAY" | "DND") => {
    await updateUserStatus(currentStatusText, presence);
    setIsOpen(false);
  };

  const handleSelectPreset = async (preset: { emoji: string; label: string; defaultMins: number }) => {
    const duration = selectedDuration > 0 ? selectedDuration : preset.defaultMins;
    const timeLabel = duration > 0 ? ` until ${getExpiryString(duration)}` : "";
    const fullText = `${preset.emoji} ${preset.label}${timeLabel}`;
    await updateUserStatus(fullText, currentPresence as any, duration);
    setIsOpen(false);
    setIsEditingCustom(false);
  };

  const handleSaveCustom = async () => {
    if (!customText.trim()) return;
    const timeLabel = selectedDuration > 0 ? ` until ${getExpiryString(selectedDuration)}` : "";
    const fullText = `${customEmoji} ${customText.trim()}${timeLabel}`;
    await updateUserStatus(fullText, currentPresence as any, selectedDuration);
    setIsOpen(false);
    setIsEditingCustom(false);
    setCustomText("");
  };

  const handleClearStatus = async () => {
    await updateUserStatus("", "ONLINE", 0);
    setIsOpen(false);
    setIsEditingCustom(false);
  };

  // Determine pill display
  const getPillLabel = () => {
    if (currentStatusText) {
      return currentStatusText.length > 22
        ? currentStatusText.slice(0, 20) + "…"
        : currentStatusText;
    }
    if (currentPresence === "DND") return "Do not disturb";
    if (currentPresence === "AWAY") return "Away";
    return "Active";
  };

  const STATUS_PRESETS = [
    { emoji: "📅", label: "In a meeting", defaultMins: 60 },
    { emoji: "🚗", label: "Travelling", defaultMins: 240 },
    { emoji: "🤒", label: "Out sick", defaultMins: 720 },
    { emoji: "🌴", label: "Vacationing", defaultMins: 1440 },
    { emoji: "🎧", label: "Focusing", defaultMins: 120 },
  ];

  return (
    <div className="relative" ref={menuRef}>
      {/* Header Status Dropdown Pill (Image 3 Top Right) */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors shadow-2xs cursor-pointer"
        title="Set status and presence"
      >
        <span
          className={`w-2 h-2 rounded-full ${
            currentPresence === "DND"
              ? "bg-rose-500"
              : currentPresence === "AWAY"
              ? "bg-slate-400"
              : "bg-emerald-500"
          }`}
        />
        <span className="truncate max-w-[75px] sm:max-w-[140px]">{getPillLabel()}</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
      </button>

      {/* Dropdown Menu (Matching Image 3) */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-76 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl py-2 z-50 animate-in fade-in zoom-in-95 duration-150">
          {/* Header section with current status badge */}
          {currentStatusText && (
            <div className="px-3.5 py-2 mb-1.5 bg-blue-50/70 dark:bg-slate-850 border-b border-blue-100/60 dark:border-slate-800 flex items-center justify-between">
              <div className="min-w-0 flex-1">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate block">
                  {currentStatusText}
                </span>
                {myStatus?.expiresAt && (
                  <span className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3 text-slate-400" />
                    Expires {new Date(myStatus.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleClearStatus}
                className="p-1 rounded text-slate-400 hover:text-rose-500 transition-colors ml-2 flex-shrink-0 cursor-pointer"
                title="Clear status"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 1. Presence Options (Automatic, Do not disturb, Set as away) */}
          <div className="px-1 space-y-0.5">
            <button
              type="button"
              onClick={handleReturnToActive}
              className={`w-full flex items-start gap-2.5 px-3 py-2 text-left rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                currentPresence === "ONLINE" && !currentStatusText ? "bg-slate-50 dark:bg-slate-800/60" : ""
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 flex-shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Automatic</p>
                <p className="text-[11px] text-slate-400">Based on chat activity</p>
              </div>
              {currentPresence === "ONLINE" && !currentStatusText && (
                <Check className="w-3.5 h-3.5 text-emerald-600 ml-auto mt-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSetPresence("DND")}
              className={`w-full flex items-start gap-2.5 px-3 py-2 text-left rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                currentPresence === "DND" ? "bg-slate-50 dark:bg-slate-800/60" : ""
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 mt-1 flex-shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Do not disturb</p>
                <p className="text-[11px] text-slate-400">Mute chat notifications</p>
              </div>
              {currentPresence === "DND" && (
                <Check className="w-3.5 h-3.5 text-rose-600 ml-auto mt-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSetPresence("AWAY")}
              className={`w-full flex items-start gap-2.5 px-3 py-2 text-left rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                currentPresence === "AWAY" ? "bg-slate-50 dark:bg-slate-800/60" : ""
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full border-2 border-slate-400 mt-1 flex-shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Set as away</p>
              </div>
              {currentPresence === "AWAY" && (
                <Check className="w-3.5 h-3.5 text-slate-600 ml-auto mt-0.5" />
              )}
            </button>
          </div>

          <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

          {/* Duration Selector ("when 4 hrs means after 4 hours i will remove the status") */}
          <div className="px-3 py-1 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5 text-slate-500 font-medium">
              <Clock className="w-3.5 h-3.5" /> Clear after:
            </span>
            <select
              value={selectedDuration}
              onChange={(e) => setSelectedDuration(Number(e.target.value))}
              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border-none text-xs font-medium cursor-pointer focus:outline-none"
            >
              {DURATION_CHOICES.map((opt) => (
                <option key={opt.minutes} value={opt.minutes}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Custom Status & Presets */}
          <div className="px-1 mt-1">
            {!isEditingCustom ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsEditingCustom(true)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>{currentStatusText ? "Edit status" : "Add a status"}</span>
                </button>

                {/* Quick Presets List (Meeting, Travelling, Out sick, etc.) */}
                <div className="mt-1 space-y-0.5">
                  {STATUS_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-left text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="text-sm">{preset.emoji}</span>
                        <span className="truncate">{preset.label}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 group-hover:text-slate-600 transition-colors">
                        {selectedDuration > 0 ? `${selectedDuration / 60 >= 1 ? `${selectedDuration / 60}h` : `${selectedDuration}m`}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="p-2 space-y-2">
                <div className="flex items-center gap-1.5">
                  <select
                    value={customEmoji}
                    onChange={(e) => setCustomEmoji(e.target.value)}
                    className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-sm border-none cursor-pointer"
                  >
                    <option value="💬">💬</option>
                    <option value="📅">📅</option>
                    <option value="🚗">🚗</option>
                    <option value="🤒">🤒</option>
                    <option value="🌴">🌴</option>
                    <option value="🎧">🎧</option>
                    <option value="💻">💻</option>
                    <option value="🍕">🍕</option>
                  </select>
                  <input
                    type="text"
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    placeholder="What's your status?"
                    className="flex-1 px-2.5 py-1 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-none focus:outline-none focus:ring-1 focus:ring-[#4A154B]"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveCustom();
                    }}
                  />
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsEditingCustom(false)}
                    className="px-2 py-0.5 text-xs text-slate-500 hover:bg-slate-100 rounded-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCustom}
                    disabled={!customText.trim()}
                    className="px-3 py-0.5 text-xs font-semibold bg-[#4A154B] text-white rounded-md hover:bg-[#611F69] disabled:opacity-50 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
