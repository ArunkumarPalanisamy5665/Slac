"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Mail, Building2, Check, X, Shield, Clock, Loader2 } from "lucide-react";
import { apiClient } from "../../lib/api-client";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useRouter } from "next/navigation";

interface InvitationsReceivedModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccepted?: (workspaceId: string) => void;
}

export const InvitationsReceivedModal: React.FC<InvitationsReceivedModalProps> = ({
  isOpen,
  onClose,
  onAccepted,
}) => {
  const { refreshWorkspaces } = useWorkspace();
  const router = useRouter();

  const [invitations, setInvitations] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInvitations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.listReceivedInvitations();
      setInvitations(data || []);
    } catch (err: any) {
      setError(err.message || "Failed to load received invitations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadInvitations();
    }
  }, [isOpen, loadInvitations]);

  if (!isOpen) return null;

  const handleAccept = async (invitation: any) => {
    setProcessingId(invitation.id);
    setError(null);
    try {
      await apiClient.acceptReceivedInvitation(invitation.id);
      await refreshWorkspaces();
      onClose();
      if (onAccepted) {
        onAccepted(invitation.workspace.id);
      } else {
        router.push(`/${invitation.workspace.id}`);
      }
    } catch (err: any) {
      setError(err.message || "Failed to accept invitation");
      setProcessingId(null);
    }
  };

  const handleDecline = async (invitationId: string) => {
    if (!confirm("Are you sure you want to decline this workspace invitation?")) {
      return;
    }
    setProcessingId(invitationId);
    setError(null);
    try {
      await apiClient.declineReceivedInvitation(invitationId);
      setInvitations((prev) => prev.filter((i) => i.id !== invitationId));
    } catch (err: any) {
      setError(err.message || "Failed to decline invitation");
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
              Workspace Invitations ({invitations.length})
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600 dark:text-indigo-400 mb-2" />
              <p className="text-xs">Checking for invitations...</p>
            </div>
          ) : invitations.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                <Mail className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No Pending Invitations
              </p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                When a team admin invites you to collaborate in their workspace, you will be able to review and join directly from here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {invitations.map((inv) => {
                const isProcessing = processingId === inv.id;
                return (
                  <div
                    key={inv.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/10 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 flex items-center justify-center font-bold text-base flex-shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {inv.workspace?.name || "Workspace"}
                          </h4>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 uppercase tracking-wider">
                            {inv.role}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          Invited by: {inv.inviter?.displayName || inv.inviter?.email || "Team Member"}
                        </p>
                        <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3" /> Sent on {new Date(inv.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        onClick={() => handleDecline(inv.id)}
                        disabled={isProcessing}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Decline
                      </button>
                      <button
                        onClick={() => handleAccept(inv)}
                        disabled={isProcessing}
                        className="px-4 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1 shadow-xs"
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
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 rounded-xl transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
