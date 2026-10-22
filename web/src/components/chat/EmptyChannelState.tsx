"use client";

import React from "react";
import { Hash, Lock } from "lucide-react";

interface EmptyChannelStateProps {
  name?: string;
  isPrivate?: boolean;
  topic?: string | null;
}

export const EmptyChannelState: React.FC<EmptyChannelStateProps> = ({
  name = "channel",
  isPrivate = false,
  topic,
}) => {
  return (
    <div className="px-6 py-8 border-b border-slate-100 dark:border-slate-800/80 mb-4 select-none">
      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 mb-3 shadow-xs">
        {isPrivate ? (
          <Lock className="w-6 h-6" />
        ) : (
          <Hash className="w-6 h-6" />
        )}
      </div>

      <h2 className="text-xl font-black text-slate-900 dark:text-slate-100">
        Welcome to #{name}!
      </h2>

      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-lg leading-relaxed">
        {topic ||
          `This is the start of the #${name} channel. Send a message to start communicating with your team.`}
      </p>
    </div>
  );
};
