"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { useRouter } from "next/navigation";
import { MainShell } from "../components/layout/MainShell";
import { Button } from "../components/ui/Button";
import { Plus, Users, Mail, Building2, Check, X, Loader2 } from "lucide-react";
import { CreateWorkspaceModal } from "../components/modals/CreateWorkspaceModal";
import { apiClient } from "../lib/api-client";

export default function RootHomePage() {
  const { user, loading: authLoading } = useAuth();
  const { workspaces, loadingWorkspaces, refreshWorkspaces } = useWorkspace();
  const router = useRouter();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [receivedInvites, setReceivedInvites] = useState<any[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadInvites = useCallback(async () => {
    if (!user) return;
    setLoadingInvites(true);
    try {
      const data = await apiClient.listReceivedInvitations();
      setReceivedInvites(data || []);
    } catch {
      // ignore
    } finally {
      setLoadingInvites(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    } else if (!authLoading && !loadingWorkspaces && workspaces.length > 0) {
      router.replace(`/${workspaces[0].id}`);
    } else if (user) {
      loadInvites();
    }
  }, [user, authLoading, workspaces, loadingWorkspaces, router, loadInvites]);

  // Auto-refresh when user is waiting on empty screen so new workspace memberships are immediately detected
  useEffect(() => {
    if (user && workspaces.length === 0) {
      const timer = setInterval(() => {
        refreshWorkspaces();
        loadInvites();
      }, 3000);
      return () => clearInterval(timer);
    }
  }, [user, workspaces.length, refreshWorkspaces, loadInvites]);

  const handleAccept = async (inv: any) => {
    setProcessingId(inv.id);
    try {
      await apiClient.acceptReceivedInvitation(inv.id);
      await refreshWorkspaces();
      router.push(`/${inv.workspace.id}`);
    } catch (err: any) {
      alert("Failed to accept invitation: " + err.message);
      setProcessingId(null);
    }
  };

  const handleDecline = async (invId: string) => {
    if (!confirm("Decline this invitation?")) return;
    setProcessingId(invId);
    try {
      await apiClient.declineReceivedInvitation(invId);
      setReceivedInvites((prev) => prev.filter((i) => i.id !== invId));
    } catch (err: any) {
      alert("Failed to decline invitation: " + err.message);
    } finally {
      setProcessingId(null);
    }
  };

  if (authLoading || loadingWorkspaces || !user) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#0F172A] text-white">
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
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-lg mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-[#4F46E5]/10 text-[#4F46E5] dark:bg-indigo-950/40 dark:text-indigo-300 flex items-center justify-center mb-4">
          <Users className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">
          Welcome to Slac, {user?.displayName}!
        </h1>

        {/* Received Invitations Card */}
        {receivedInvites.length > 0 && (
          <div className="w-full mt-6 p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-left space-y-3 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2 text-xs font-bold text-[#4F46E5] dark:text-purple-300">
              <Mail className="w-4 h-4" />
              <span>
                You have {receivedInvites.length} pending workspace invitation
                {receivedInvites.length > 1 ? "s" : ""}!
              </span>
            </div>

            <div className="space-y-2">
              {receivedInvites.map((inv) => {
                const isProcessing = processingId === inv.id;
                return (
                  <div
                    key={inv.id}
                    className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#4F46E5]/10 dark:bg-purple-950 text-[#4F46E5] dark:text-purple-300 flex items-center justify-center font-bold text-xs flex-shrink-0">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                          {inv.workspace?.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          Invited by {inv.inviter?.displayName || inv.inviter?.email} ({inv.role})
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => handleDecline(inv.id)}
                        disabled={isProcessing}
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        Decline
                      </button>
                      <button
                        onClick={() => handleAccept(inv)}
                        disabled={isProcessing}
                        className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-1 shadow-xs disabled:opacity-50"
                      >
                        {isProcessing ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Joining...
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" /> Accept & Join
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <p className="text-sm text-slate-500 dark:text-slate-400 mt-5 leading-relaxed">
          {receivedInvites.length > 0
            ? "You can accept an invitation above, or create your own workspace to start collaborating."
            : "You are not currently a member of any workspaces. Create a new workspace to get started with your team."}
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
