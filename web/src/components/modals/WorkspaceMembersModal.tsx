"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Users, Shield, Trash2, Search, X, Mail, Clock, Loader2, UserPlus, AlertCircle } from "lucide-react";
import { apiClient } from "../../lib/api-client";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { WorkspaceMember } from "../../lib/types";
import { Avatar } from "../ui/Avatar";
import { InviteMemberModal } from "./InviteMemberModal";

interface WorkspaceMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: "members" | "invitations";
}

export const WorkspaceMembersModal: React.FC<WorkspaceMembersModalProps> = ({
  isOpen,
  onClose,
  initialTab = "members",
}) => {
  const { currentWorkspace, refreshWorkspaces } = useWorkspace();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<"members" | "invitations">(initialTab);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    if (!currentWorkspace) return;
    setLoading(true);
    try {
      const data = await apiClient.getWorkspaceMembers(currentWorkspace.id);
      setMembers(data || []);
    } catch (err) {
      console.error("Failed to load workspace members:", err);
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace]);

  const loadInvitations = useCallback(async () => {
    if (!currentWorkspace) return;
    setLoadingInvites(true);
    try {
      const data = await apiClient.listWorkspaceInvitations(currentWorkspace.id);
      setInvitations(data || []);
    } catch (err) {
      console.error("Failed to load workspace invitations:", err);
    } finally {
      setLoadingInvites(false);
    }
  }, [currentWorkspace]);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    loadMembers();
    loadInvitations();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const currentUserMembership = members.find((m) => m.userId === user?.id);
  const isWorkspaceOwner =
    currentUserMembership?.role === "OWNER" ||
    currentWorkspace?.role === "OWNER";
  const canManageRoles =
    isWorkspaceOwner ||
    currentUserMembership?.role === "ADMIN" ||
    currentWorkspace?.role === "ADMIN";

  const handleRoleChange = async (
    targetUserId: string,
    newRole: "ADMIN" | "MEMBER" | "GUEST" | "TRANSFER_OWNER",
  ) => {
    if (!currentWorkspace) return;
    if (newRole === "TRANSFER_OWNER") {
      const targetUser = members.find((m) => m.userId === targetUserId)?.user;
      if (
        !confirm(
          `Are you sure you want to transfer workspace ownership to ${targetUser?.displayName || "this member"}? You will become an ADMIN.`,
        )
      ) {
        return;
      }
      setUpdatingRoleId(targetUserId);
      try {
        await apiClient.transferWorkspaceOwnership(
          currentWorkspace.id,
          targetUserId,
        );
        await loadMembers();
        refreshWorkspaces?.();
      } catch (err: any) {
        alert("Failed to transfer ownership: " + err.message);
      } finally {
        setUpdatingRoleId(null);
      }
      return;
    }

    setUpdatingRoleId(targetUserId);
    try {
      await apiClient.updateWorkspaceMemberRole(
        currentWorkspace.id,
        targetUserId,
        newRole,
      );
      setMembers((prev) =>
        prev.map((m) =>
          m.userId === targetUserId ? { ...m, role: newRole } : m,
        ),
      );
    } catch (err: any) {
      alert("Failed to update role: " + err.message);
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleRemoveMember = async (targetUserId: string, displayName: string) => {
    if (
      !currentWorkspace ||
      !confirm(`Are you sure you want to remove ${displayName} from the workspace?`)
    ) {
      return;
    }
    try {
      await apiClient.removeWorkspaceMember(currentWorkspace.id, targetUserId);
      setMembers((prev) => prev.filter((m) => m.userId !== targetUserId));
    } catch (err: any) {
      alert("Failed to remove member: " + err.message);
    }
  };

  const handleRevokeInvitation = async (invitationId: string, email: string) => {
    if (!currentWorkspace) return;
    if (
      !confirm(`Are you sure you want to remove and cancel the invitation for ${email}?`)
    ) {
      return;
    }
    setRevokingId(invitationId);
    try {
      await apiClient.revokeWorkspaceInvitation(currentWorkspace.id, invitationId);
      setInvitations((prev) => prev.filter((i) => i.id !== invitationId));
    } catch (err: any) {
      alert("Failed to remove invitation: " + err.message);
    } finally {
      setRevokingId(null);
    }
  };

  const filteredMembers = members.filter((m) => {
    const q = search.toLowerCase();
    const name = m.user?.displayName?.toLowerCase() || "";
    const email = m.user?.email?.toLowerCase() || "";
    return name.includes(q) || email.includes(q);
  });

  const filteredInvitations = invitations.filter((inv) => {
    const q = search.toLowerCase();
    const email = inv.email?.toLowerCase() || "";
    const inviterName = inv.inviter?.displayName?.toLowerCase() || "";
    const inviterEmail = inv.inviter?.email?.toLowerCase() || "";
    return email.includes(q) || inviterName.includes(q) || inviterEmail.includes(q);
  });

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#4F46E5] dark:text-purple-400" />
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                {currentWorkspace?.name} — Members & Invitations
              </h3>
            </div>
            <button
              onClick={onClose}
              aria-label="Close modal"
              data-testid="close-members-modal"
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs (Members vs Pending Invitations) */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 bg-slate-50/50 dark:bg-slate-950/40">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("members")}
                className={`py-3 px-3.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeTab === "members"
                    ? "border-[#0084ff] text-[#0084ff] dark:text-sky-400 dark:border-sky-400"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Members ({members.length})</span>
              </button>

              {canManageRoles && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("invitations");
                    loadInvitations();
                  }}
                  className={`py-3 px-3.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                    activeTab === "invitations"
                      ? "border-[#0084ff] text-[#0084ff] dark:text-sky-400 dark:border-sky-400"
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Pending Invitations</span>
                  {invitations.length > 0 && (
                    <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-sky-100 text-[#0084ff] dark:bg-sky-950/60 dark:text-sky-300 font-bold">
                      {invitations.length}
                    </span>
                  )}
                </button>
              )}
            </div>

            {canManageRoles && (
              <button
                type="button"
                onClick={() => setIsInviteModalOpen(true)}
                className="my-1.5 px-3 py-1.5 rounded-xl bg-[#0084ff] hover:bg-[#0073e6] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Invite People</span>
              </button>
            )}
          </div>

          {/* Search Bar */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  activeTab === "members"
                    ? "Search members by name or email..."
                    : "Search invitations by email or inviter admin..."
                }
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0084ff]"
              />
            </div>
          </div>

          {/* Tab 1: Workspace Members List */}
          {activeTab === "members" && (
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-10 text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0084ff] mb-2" />
                  <p className="text-xs">Loading members...</p>
                </div>
              ) : filteredMembers.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  No members found.
                </div>
              ) : (
                filteredMembers.map((m) => {
                  const u = m.user;
                  const isSelf = u.id === user?.id;
                  return (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-850 border border-slate-100 dark:border-slate-800/60 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={u.displayName || u.email}
                          src={u.avatarUrl}
                          size="md"
                        />
                        <div className="min-w-0 truncate">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate">
                              {u.displayName}
                            </span>
                            {isSelf && (
                              <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded font-medium">
                                You
                              </span>
                            )}
                            {u.statusText && (
                              <span
                                className="text-[10px] bg-sky-50 dark:bg-sky-950/40 text-[#0084ff] dark:text-sky-300 border border-sky-200 dark:border-sky-800 px-1.5 py-0.2 rounded-full font-medium truncate max-w-[160px]"
                                title={u.statusText}
                              >
                                {u.statusText}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">
                            {u.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        {canManageRoles && !isSelf && m.role !== "OWNER" ? (
                          <select
                            value={m.role}
                            disabled={updatingRoleId === m.userId}
                            onChange={(e: any) =>
                              handleRoleChange(m.userId, e.target.value)
                            }
                            className="text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-300 font-medium focus:outline-none focus:ring-1 focus:ring-[#0084ff] cursor-pointer disabled:opacity-50"
                          >
                            <option value="MEMBER">Member</option>
                            <option value="ADMIN">Admin</option>
                            <option value="GUEST">Guest</option>
                            {isWorkspaceOwner && (
                              <option value="TRANSFER_OWNER">Transfer Ownership</option>
                            )}
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                            {m.role === "OWNER" && (
                              <Shield className="w-3 h-3 text-amber-500" />
                            )}
                            {m.role}
                          </span>
                        )}

                        {canManageRoles && !isSelf && m.role !== "OWNER" && (
                          <button
                            onClick={() => handleRemoveMember(m.userId, u.displayName)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                            title="Remove member"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Tab 2: Pending Invitations List (With Admin details and Remove button) */}
          {activeTab === "invitations" && (
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingInvites ? (
                <div className="flex flex-col items-center justify-center py-10 text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0084ff] mb-2" />
                  <p className="text-xs">Loading sent invitations...</p>
                </div>
              ) : filteredInvitations.length === 0 ? (
                <div className="text-center py-10 px-4 space-y-2">
                  <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                    <Mail className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    No Pending Invitations
                  </p>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    Active invitations sent by admins to join this workspace will be listed here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsInviteModalOpen(true)}
                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0084ff] hover:bg-[#0073e6] text-white text-xs font-semibold cursor-pointer transition-colors shadow-xs"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Send An Invitation</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">
                    Active invitations awaiting recipient response:
                  </p>
                  {filteredInvitations.map((inv) => {
                    const isRevoking = revokingId === inv.id;
                    const inviterName =
                      inv.inviter?.displayName || inv.inviter?.email || "Workspace Admin";
                    return (
                      <div
                        key={inv.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">
                              {inv.email}
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md bg-purple-100 text-[#4F46E5] dark:bg-purple-900/40 dark:text-purple-300 uppercase">
                              {inv.role}
                            </span>
                          </div>

                          {/* Admin Who Sent the Invite */}
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 flex items-center gap-1.5 flex-wrap">
                            <span className="text-slate-400">Invited by:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {inviterName}
                            </span>
                            {inv.inviter?.email && inv.inviter?.displayName && (
                              <span className="text-[10px] text-slate-400">
                                ({inv.inviter.email})
                              </span>
                            )}
                          </div>

                          <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Sent on{" "}
                            {new Date(inv.createdAt).toLocaleDateString()}
                            {inv.expiresAt && (
                              <span>
                                • Expires {new Date(inv.expiresAt).toLocaleDateString()}
                              </span>
                            )}
                          </p>
                        </div>

                        {/* Remove / Cancel Invite Action */}
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRevokeInvitation(inv.id, inv.email)}
                            disabled={isRevoking}
                            title="Cancel and remove this invitation"
                            className="px-2.5 py-1.5 text-rose-600 hover:text-white hover:bg-rose-600 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold disabled:opacity-50"
                          >
                            {isRevoking ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <>
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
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
          )}
        </div>
      </div>

      {/* Invite Member Sub-modal */}
      <InviteMemberModal
        isOpen={isInviteModalOpen}
        onClose={() => {
          setIsInviteModalOpen(false);
          loadInvitations();
        }}
        initialTab="invite"
      />
    </>
  );
};
