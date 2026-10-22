"use client";

import React from "react";
import { cn, getInitials, getAvatarColor } from "../../lib/utils";

interface AvatarProps {
  name?: string | null;
  src?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  status?: "ONLINE" | "AWAY" | "OFFLINE";
  className?: string;
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  src,
  size = "md",
  status,
  className,
}) => {
  const sizeClasses = {
    sm: "w-7 h-7 text-xs",
    md: "w-9 h-9 text-sm",
    lg: "w-11 h-11 text-base",
    xl: "w-16 h-16 text-xl",
  };

  const statusDotSizes = {
    sm: "w-2 h-2 border-[1.5px]",
    md: "w-2.5 h-2.5 border-2",
    lg: "w-3 h-3 border-2",
    xl: "w-4 h-4 border-2",
  };

  const statusColors = {
    ONLINE: "bg-emerald-500",
    AWAY: "bg-amber-500",
    OFFLINE: "bg-slate-400",
  };

  const initials = getInitials(name);
  const bgColor = getAvatarColor(name);

  return (
    <div className={cn("relative inline-flex flex-shrink-0", className)}>
      {src ? (
        <img
          src={src}
          alt={name || "Avatar"}
          className={cn(
            "rounded-lg object-cover shadow-sm",
            sizeClasses[size],
          )}
        />
      ) : (
        <div
          className={cn(
            "rounded-lg flex items-center justify-center font-bold text-white shadow-sm select-none",
            bgColor,
            sizeClasses[size],
          )}
        >
          {initials}
        </div>
      )}

      {status && (
        <span
          className={cn(
            "absolute -bottom-0.5 -right-0.5 rounded-full border-white dark:border-slate-900",
            statusColors[status],
            statusDotSizes[size],
          )}
        />
      )}
    </div>
  );
};
