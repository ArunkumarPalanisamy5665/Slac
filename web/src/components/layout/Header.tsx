"use client";

import React, { useState } from "react";
import { Search, Hash, Lock, MapPin } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";

interface HeaderProps {
  title?: string;
  topic?: string | null;
  isPrivate?: boolean;
  onOpenShareLocation?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title = "General",
  topic,
  isPrivate = false,
  onOpenShareLocation,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const { currentWorkspace } = useWorkspace();

  return (
    <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 flex items-center justify-between z-10 flex-shrink-0">
      {/* Title & Topic */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100 text-base">
          {isPrivate ? (
            <Lock className="w-4 h-4 text-slate-500" />
          ) : (
            <Hash className="w-4 h-4 text-slate-500" />
          )}
          <span className="truncate">{title}</span>
        </div>

        {topic && (
          <>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs md:max-w-md">
              {topic}
            </p>
          </>
        )}
      </div>

      {/* Right Controls: Location Share & Search */}
      <div className="flex items-center gap-3">
        {onOpenShareLocation && (
          <button
            onClick={onOpenShareLocation}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 transition-colors"
            title="Share live location coordinates"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Share Location</span>
          </button>
        )}

        <div className="relative w-48 sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={`Search ${currentWorkspace?.name || "workspace"}...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#4A154B]"
          />
        </div>
      </div>
    </header>
  );
};
