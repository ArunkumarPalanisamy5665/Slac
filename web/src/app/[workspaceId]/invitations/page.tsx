"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { MainShell } from "../../../components/layout/MainShell";
import { useWorkspace } from "../../../context/WorkspaceContext";
import { useAuth } from "../../../context/AuthContext";
import { apiClient } from "../../../lib/api-client";
import {
  Clock,
  Mail,
  UserPlus,
  ArrowLeft,
  Search,
  Trash2,
  Check,
  Copy,
  Building2,
  Shield,
  Loader2,
  Menu,
  RefreshCw,
  Send,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { Avatar } from "../../../components/ui/Avatar";
import Link from "next/link";

function InvitationsContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const workspaceId = params?.workspaceId as string;
  const initialTab = (searchParams?.get("tab") as "sent" | "received") || "sent";

  const { currentWorkspace, workspaces, refreshWorkspaces, toggleMobileNav } = useWorkspace();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<"sent" | "received">(initialTab);

  // Sent invitations state
  const [sentInvitations, setSentInvitations] = useState<any[]>([]);
  const [loadingSent, setLoadingSent] = useState<boolean>(true);
  const [sentSearch, setSentSearch] = useState<string>("");
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Inline Send Invite Form state
  const [showInviteForm, setShowInviteForm] = useState<boolean>(false);
  const [inviteEmail, setInviteEmail] = useState<string>("");
  const [inviteRole, setInviteRole] = useState<"MEMBER" | "ADMIN" | "GUEST">("MEMBER");
  const [isSendingInvite, setIsSendingInvite] = useState<boolean>(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<boolean>(false);

  // Received invitations state
  const [receivedInvitations, setReceivedInvitations] = useState<any[]>([]);
  const [loadingReceived, setLoadingReceived] = useState<boolean>(true);
  const [processingReceivedId, setProcessingReceivedId] = useState<string | null>(null);
  const [receivedError, setReceivedError] = useState<string | null>(null);

  // Sync tab with search param if changed externally
  useEffect(() => {
    const tabParam = searchParams?.get("tab");
    if (tabParam === "sent" || tabParam === "received") {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  // Load sent invitations
  const loadSentInvitations = useCallback(async () => {
    const wsId = workspaceId || currentWorkspace?.id;
    if (!wsId) return;
    const ws = currentWorkspace || workspaces.find((w) => w.id === wsId);
    if (ws && ws.role !== "OWNER" && ws.role !== "ADMIN") {
      setSentInvitations([]);
      setLoadingSent(false);
      return;
    }
    setLoadingSent(true);
    try {
      const data = await apiClient.listWorkspaceInvitations(wsId);
      setSentInvitations(data || []);
    } catch (err: any) {
      console.error("Failed to load sent invitations:", err);
    } finally {
      setLoadingSent(false);
    }
  }, [workspaceId, currentWorkspace, workspaces]);

  // Load received invitations
  const loadReceivedInvitations = useCallback(async () => {
    setLoadingReceived(true);
    setReceivedError(null);
    try {
      const data = await apiClient.listReceivedInvitations();
      setReceivedInvitations(data || []);
    } catch (err: any) {
      setReceivedError(err.message || "Failed to load received invitations");
    } finally {
      setLoadingReceived(false);
    }
  }, []);

  useEffect(() => {
    loadSentInvitations();
    loadReceivedInvitations();
  }, [loadSentInvitations, loadReceivedInvitations]);

  // Handle Revoke Sent Invitation
  const handleRevokeSent = async (invitationId: string, email: string) => {
    const wsId = workspaceId || currentWorkspace?.id;
    if (!wsId) return;
    if (!confirm(`Are you sure you want to cancel and remove the invitation for ${email}?`)) {
      return;
    }
    setRevokingId(invitationId);
    try {
      await apiClient.revokeWorkspaceInvitation(wsId, invitationId);
      setSentInvitations((prev) => prev.filter((i) => i.id !== invitationId));
    } catch (err: any) {
      alert("Failed to remove invitation: " + err.message);
    } finally {
      setRevokingId(null);
    }
  };

  // Handle Send New Invite
  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const wsId = workspaceId || currentWorkspace?.id;
    if (!wsId || !inviteEmail.trim()) return;

    setIsSendingInvite(true);
    setInviteError(null);
    setGeneratedToken(null);
    try {
      const inv = await apiClient.createWorkspaceInvitation(
        wsId,
        inviteEmail.trim(),
        inviteRole,
      );
      if (inv?.token) {
        setGeneratedToken(inv.token);
      } else {
        alert("Invitation created and email sent successfully!");
        setShowInviteForm(false);
        setInviteEmail("");
      }
      loadSentInvitations();
    } catch (err: any) {
      setInviteError(err.message || "Failed to send invitation");
    } finally {
      setIsSendingInvite(false);
    }
  };

  // Handle Accept Received Invitation
  const handleAcceptReceived = async (invitation: any) => {
    setProcessingReceivedId(invitation.id);
    setReceivedError(null);
    try {
      await apiClient.acceptReceivedInvitation(invitation.id);
      await refreshWorkspaces?.();
      setReceivedInvitations((prev) => prev.filter((i) => i.id !== invitation.id));
      router.push(`/${invitation.workspace.id}`);
    } catch (err: any) {
      setReceivedError(err.message || "Failed to accept invitation");
      setProcessingReceivedId(null);
    }
  };

  // Handle Decline Received Invitation
  const handleDeclineReceived = async (invitationId: string, workspaceName: string) => {
    if (!confirm(`Decline the invitation to join ${workspaceName}?`)) {
      return;
    }
    setProcessingReceivedId(invitationId);
    setReceivedError(null);
    try {
      await apiClient.declineReceivedInvitation(invitationId);
      setReceivedInvitations((prev) => prev.filter((i) => i.id !== invitationId));
    } catch (err: any) {
      setReceivedError(err.message || "Failed to decline invitation");
    } finally {
      setProcessingReceivedId(null);
    }
  };

  // Filter sent invitations by search
  const filteredSent = sentInvitations.filter((inv) => {
    const q = sentSearch.toLowerCase();
    const email = inv.email?.toLowerCase() || "";
    const inviterName = inv.inviter?.displayName?.toLowerCase() || "";
    const inviterEmail = inv.inviter?.email?.toLowerCase() || "";
    return email.includes(q) || inviterName.includes(q) || inviterEmail.includes(q);
  });

  const activeWs = currentWorkspace || workspaces.find((w) => w.id === workspaceId);
  const isWorkspaceAdminOrOwner =
    activeWs?.role === "OWNER" || activeWs?.role === "ADMIN";

  return (
    <MainShell>
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-slate-50/50 dark:bg-slate-950/40">
        {/* Top Navigation Bar */}
        <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 flex items-center justify-between z-10 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile Hamburger Menu Toggle */}
            <button
              type="button"
              onClick={toggleMobileNav}
              aria-label="Open channels navigation"
              className="md:hidden p-1.5 -ml-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link
              href={`/${workspaceId}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to {activeWs?.name || "workspace"}</span>
            </Link>

            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>

            <h1 className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
              Invitations Management
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadSentInvitations();
                loadReceivedInvitations();
              }}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Refresh invitations"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Tab Switcher Bar */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab("sent");
                router.replace(`/${workspaceId}/invitations?tab=sent`, { scroll: false });
              }}
              className={`py-3.5 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === "sent"
                  ? "border-[#0084ff] text-[#0084ff]"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Manage sent invitations</span>
              {sentInvitations.length > 0 && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  activeTab === "sent"
                    ? "bg-sky-100 text-[#0084ff] dark:bg-sky-950 dark:text-sky-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                }`}>
                  {sentInvitations.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("received");
                router.replace(`/${workspaceId}/invitations?tab=received`, { scroll: false });
              }}
              className={`py-3.5 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === "received"
                  ? "border-[#0084ff] text-[#0084ff]"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Mail className="w-4 h-4" />
              <span>Received invitations</span>
              {receivedInvitations.length > 0 && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  activeTab === "received"
                    ? "bg-sky-100 text-[#0084ff] dark:bg-sky-950 dark:text-sky-300"
                    : "bg-rose-500 text-white"
                }`}>
                  {receivedInvitations.length}
                </span>
              )}
            </button>
          </div>

          {isWorkspaceAdminOrOwner && activeTab === "sent" && !showInviteForm && (
            <button
              type="button"
              onClick={() => setShowInviteForm(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0084ff] hover:bg-[#0073e6] text-white transition-colors cursor-pointer shadow-sm"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Invite Member</span>
            </button>
          )}
        </div>

        {/* Screen Content Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-5xl w-full mx-auto space-y-6">
          {/* TAB 1: MANAGE SENT INVITATIONS */}
          {activeTab === "sent" && (
            <div className="space-y-4">
              {!isWorkspaceAdminOrOwner ? (
                <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                    <Shield className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                    Admin Privileges Required
                  </h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Only workspace admins and owners can send invitations and manage pending invite links for {activeWs?.name || "this workspace"}.
                  </p>
                </div>
              ) : (
                <>
                  {/* Inline Send Invite Form (Collapsible) */}
                  {showInviteForm && (
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-900 shadow-sm space-y-4 animate-in fade-in zoom-in-98 duration-150">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-[#0084ff] flex items-center justify-center">
                        <UserPlus className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Invite a new member to {activeWs?.name}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Recipients will receive an invite to collaborate in this workspace.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowInviteForm(false);
                        setInviteError(null);
                        setGeneratedToken(null);
                      }}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {inviteError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      <span>{inviteError}</span>
                    </div>
                  )}

                  <form onSubmit={handleCreateInvite} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Email address
                        </label>
                        <input
                          type="email"
                          required
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          placeholder="colleague@example.com"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Workspace Role
                        </label>
                        <select
                          value={inviteRole}
                          onChange={(e: any) => setInviteRole(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0084ff] cursor-pointer"
                        >
                          <option value="MEMBER">Member</option>
                          <option value="ADMIN">Admin</option>
                          <option value="GUEST">Guest</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowInviteForm(false)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSendingInvite || !inviteEmail.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#0084ff] hover:bg-[#0073e6] text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {isSendingInvite ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Sending...</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            <span>Send Invitation</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  {/* Generated Invitation Link Box */}
                  {generatedToken && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          Invitation Link Ready!
                        </p>
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 truncate">
                          {typeof window !== "undefined" ? `${window.location.origin}/accept-invite?token=${generatedToken}&workspaceId=${workspaceId}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const acceptUrl = `${window.location.origin}/accept-invite?token=${generatedToken}&workspaceId=${workspaceId}`;
                          navigator.clipboard.writeText(acceptUrl);
                          setCopiedToken(true);
                          setTimeout(() => setCopiedToken(false), 2000);
                        }}
                        className="flex-shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors cursor-pointer"
                      >
                        {copiedToken ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Copy Link
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Sent Invitations Control Bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={sentSearch}
                    onChange={(e) => setSentSearch(e.target.value)}
                    placeholder="Search by recipient email or admin name..."
                    className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
                  />
                </div>

                {!showInviteForm && (
                  <button
                    type="button"
                    onClick={() => setShowInviteForm(true)}
                    className="sm:hidden inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0084ff] text-white cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Invite Member</span>
                  </button>
                )}
              </div>

              {/* Sent Invitations List */}
              {loadingSent ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0084ff] mb-2" />
                  <p className="text-xs">Loading sent invitations...</p>
                </div>
              ) : filteredSent.length === 0 ? (
                <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/40 text-[#0084ff] flex items-center justify-center mx-auto">
                    <Clock className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                    No pending invitations found
                  </h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {sentSearch
                      ? "No invitations match your search filter."
                      : "You have not sent any pending invitations for this workspace yet."}
                  </p>
                  {!showInviteForm && (
                    <button
                      type="button"
                      onClick={() => setShowInviteForm(true)}
                      className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0084ff] hover:bg-[#0073e6] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Send your first invite</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 shadow-sm">
                  {filteredSent.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <Avatar name={inv.email} size="md" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                              {inv.email}
                            </span>
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/40 text-[#0084ff] dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                              {inv.role}
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Pending
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                            {inv.inviter && (
                              <p>
                                Invited by:{" "}
                                <span className="font-medium text-slate-600 dark:text-slate-300">
                                  {inv.inviter.displayName || inv.inviter.email}
                                </span>{" "}
                                ({inv.inviter.email})
                              </p>
                            )}
                            <span>•</span>
                            <p>
                              Sent: {new Date(inv.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleRevokeSent(inv.id, inv.email)}
                          disabled={revokingId === inv.id}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900 transition-colors cursor-pointer disabled:opacity-50"
                          title="Revoke and cancel invitation"
                        >
                          {revokingId === inv.id ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Removing...</span>
                            </>
                          ) : (
                            <>
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
                </>
              )}
            </div>
          )}

          {/* TAB 2: RECEIVED INVITATIONS */}
          {activeTab === "received" && (
            <div className="space-y-4">
              {receivedError && (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{receivedError}</span>
                </div>
              )}

              {loadingReceived ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0084ff] mb-2" />
                  <p className="text-xs">Loading received invitations...</p>
                </div>
              ) : receivedInvitations.length === 0 ? (
                <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-950/40 text-[#4F46E5] dark:text-purple-300 flex items-center justify-center mx-auto">
                    <Mail className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                    No received invitations
                  </h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    You have no pending invitations to join workspaces at this time. When a workspace admin invites your email ({user?.email}), it will appear here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {receivedInvitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                            {inv.workspace?.name?.[0]?.toUpperCase() || "W"}
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                              {inv.workspace?.name || "Workspace"}
                            </h4>
                            <p className="text-[11px] text-slate-400 truncate">
                              slac.test/{inv.workspace?.slug || "workspace"}
                            </p>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 text-[11px]">Invited Role</span>
                            <span className="font-bold uppercase text-[10px] px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-[#0084ff] dark:text-sky-300">
                              {inv.role}
                            </span>
                          </div>
                          {inv.inviter && (
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500 text-[11px]">Invited By</span>
                              <span className="font-medium text-slate-700 dark:text-slate-300 text-[11px] truncate max-w-[170px]">
                                {inv.inviter.displayName || inv.inviter.email}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 text-[11px]">Received</span>
                            <span className="text-slate-500 text-[11px]">
                              {new Date(inv.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => handleAcceptReceived(inv)}
                          disabled={processingReceivedId === inv.id}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#0084ff] hover:bg-[#0073e6] text-white transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {processingReceivedId === inv.id ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Joining...</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Accept & Join</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeclineReceived(inv.id, inv.workspace?.name || "this workspace")}
                          disabled={processingReceivedId === inv.id}
                          className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </MainShell>
  );
}

export default function InvitationsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen w-screen flex items-center justify-center bg-white dark:bg-slate-900">
          <Loader2 className="w-8 h-8 animate-spin text-[#0084ff]" />
        </div>
      }
    >
      <InvitationsContent />
    </Suspense>
  );
}
