"use client";

import React, { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { WorkspaceSidebar } from "./WorkspaceSidebar";
import { ChannelsSidebar } from "./ChannelsSidebar";
import { CreateChannelModal } from "../modals/CreateChannelModal";
import { CreateWorkspaceModal } from "../modals/CreateWorkspaceModal";
import { NewDirectMessageModal } from "../modals/NewDirectMessageModal";
import { useRouter } from "next/navigation";

interface MainShellProps {
  children: React.ReactNode;
}

export const MainShell: React.FC<MainShellProps> = ({ children }) => {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);
  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false);
  const [isNewDMOpen, setIsNewDMOpen] = useState(false);

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#3F0E40] text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-white/30 border-t-white rounded-full animate-spin" />
          <p className="text-sm font-bold tracking-wide">Launching Slac...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    router.push("/login");
    return null;
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-white dark:bg-slate-900">
      {/* 1. Left Workspace Bar */}
      <WorkspaceSidebar
        onOpenCreateWorkspace={() => setIsCreateWorkspaceOpen(true)}
      />

      {/* 2. Channel & DM Navigation Sidebar */}
      <ChannelsSidebar
        onOpenCreateChannel={() => setIsCreateChannelOpen(true)}
        onOpenNewDM={() => setIsNewDMOpen(true)}
      />

      {/* 3. Main Center Content Pane */}
      <main className="flex-1 flex flex-col min-w-0 bg-white dark:bg-slate-900 relative">
        {children}
      </main>

      {/* Modals */}
      <CreateChannelModal
        isOpen={isCreateChannelOpen}
        onClose={() => setIsCreateChannelOpen(false)}
      />
      <CreateWorkspaceModal
        isOpen={isCreateWorkspaceOpen}
        onClose={() => setIsCreateWorkspaceOpen(false)}
      />
      <NewDirectMessageModal
        isOpen={isNewDMOpen}
        onClose={() => setIsNewDMOpen(false)}
      />
    </div>
  );
};
