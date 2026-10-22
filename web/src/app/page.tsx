"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { useRouter } from "next/navigation";
import { MainShell } from "../components/layout/MainShell";
import { Button } from "../components/ui/Button";
import { Plus, Users } from "lucide-react";
import { CreateWorkspaceModal } from "../components/modals/CreateWorkspaceModal";

export default function RootHomePage() {
  const { user, loading: authLoading } = useAuth();
  const { workspaces, loadingWorkspaces } = useWorkspace();
  const router = useRouter();
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    } else if (!authLoading && !loadingWorkspaces && workspaces.length > 0) {
      router.push(`/${workspaces[0].id}`);
    }
  }, [user, authLoading, workspaces, loadingWorkspaces, router]);

  if (authLoading || loadingWorkspaces) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#3F0E40] text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-white/30 border-t-white rounded-full animate-spin" />
          <p className="text-sm font-bold tracking-wide">Loading workspace...</p>
        </div>
      </div>
    );
  }

  // If user has no workspaces yet
  return (
    <MainShell>
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-md mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-[#4A154B]/10 text-[#4A154B] dark:bg-indigo-950/40 dark:text-indigo-300 flex items-center justify-center mb-4">
          <Users className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">
          Welcome to Slac, {user?.displayName}!
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
          You are not currently a member of any workspaces. Create a new
          workspace to get started with your team.
        </p>

        <Button
          onClick={() => setIsModalOpen(true)}
          className="mt-6 flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Create Workspace
        </Button>

        <CreateWorkspaceModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
        />
      </div>
    </MainShell>
  );
}
