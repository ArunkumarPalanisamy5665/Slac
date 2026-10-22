"use client";

import React, { useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { Avatar } from "../ui/Avatar";
import { Plus, LogOut, Wifi, WifiOff } from "lucide-react";
import { cn, getInitials } from "../../lib/utils";

interface WorkspaceSidebarProps {
  onOpenCreateWorkspace: () => void;
}

export const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
  onOpenCreateWorkspace,
}) => {
  const { workspaces, currentWorkspace, selectWorkspace } = useWorkspace();
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();
  const [showUserMenu, setShowUserMenu] = useState(false);

  return (
    <aside className="w-[68px] bg-[#3F0E40] dark:bg-[#1A1D21] flex flex-col items-center py-3 select-none flex-shrink-0 z-20 border-r border-[#522653] dark:border-slate-800">
      {/* Workspace Icons */}
      <div className="flex-1 w-full flex flex-col items-center space-y-3 overflow-y-auto no-scrollbar">
        {workspaces.map((ws) => {
          const isActive = currentWorkspace?.id === ws.id;
          return (
            <div key={ws.id} className="relative group w-full flex justify-center">
              {/* Active Pill Indicator */}
              <span
                className={cn(
                  "absolute left-0 top-1/2 -translate-y-1/2 w-1 bg-white rounded-r-md transition-all duration-200",
                  isActive
                    ? "h-9 opacity-100"
                    : "h-0 opacity-0 group-hover:h-4 group-hover:opacity-75",
                )}
              />

              <button
                onClick={() => selectWorkspace(ws.id)}
                className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm transition-all duration-150 cursor-pointer shadow-md",
                  isActive
                    ? "bg-white text-[#3F0E40] ring-2 ring-white/50"
                    : "bg-[#522653] text-white/80 hover:bg-[#611F69] hover:text-white hover:rounded-lg",
                )}
                title={ws.name}
              >
                {ws.iconUrl ? (
                  <img
                    src={ws.iconUrl}
                    alt={ws.name}
                    className="w-full h-full rounded-xl object-cover"
                  />
                ) : (
                  getInitials(ws.name)
                )}
              </button>
            </div>
          );
        })}

        {/* Add Workspace Button */}
        <button
          onClick={onOpenCreateWorkspace}
          className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer group"
          title="Add a workspace"
        >
          <Plus className="w-5 h-5 text-white/80 group-hover:text-white transition-transform group-hover:scale-110" />
        </button>
      </div>

      {/* Socket Connection & User Profile */}
      <div className="pt-3 border-t border-white/10 w-full flex flex-col items-center gap-2 relative">
        {/* Connection status indicator */}
        <div
          className="cursor-help"
          title={isConnected ? "Real-time chat connected" : "Connecting to chat..."}
        >
          {isConnected ? (
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 block ring-2 ring-emerald-400/30 animate-pulse" />
          ) : (
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 block ring-2 ring-amber-400/30" />
          )}
        </div>

        {/* User Avatar with Profile Menu */}
        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="cursor-pointer focus:outline-none"
          >
            <Avatar
              name={user?.displayName || user?.email}
              size="md"
              status={isConnected ? "ONLINE" : "OFFLINE"}
              className="hover:ring-2 hover:ring-white/40 transition-all"
            />
          </button>

          {showUserMenu && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShowUserMenu(false)}
              />
              <div className="absolute bottom-2 left-14 z-40 w-64 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 p-3 text-slate-800 dark:text-slate-100 animate-in fade-in zoom-in-95 duration-100">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <Avatar name={user?.displayName} size="md" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold truncate">
                      {user?.displayName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {user?.email}
                    </p>
                  </div>
                </div>

                <div className="py-2 text-xs flex items-center justify-between text-slate-500">
                  <span>Connection:</span>
                  <span
                    className={cn(
                      "font-semibold flex items-center gap-1",
                      isConnected ? "text-emerald-600" : "text-amber-600",
                    )}
                  >
                    {isConnected ? (
                      <>
                        <Wifi className="w-3.5 h-3.5" /> Online
                      </>
                    ) : (
                      <>
                        <WifiOff className="w-3.5 h-3.5" /> Reconnecting
                      </>
                    )}
                  </span>
                </div>

                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    logout();
                  }}
                  className="w-full mt-2 flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer text-left"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign out of Slac
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
