"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Mail, Shield, UserPlus, X, Check, Copy, Trash2, Clock, Loader2, Send, RefreshCw } from "lucide-react";
import { apiClient } from "../../lib/api-client";
import { useWorkspace } from "../../context/WorkspaceContext";

interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: "invite" | "sent";
}

export const InviteMemberModal: React.FC<InviteMemberModalProps> = ({
  isOpen,
  onClose,
  initialTab = "invite",
}) => {
  const { currentWorkspace } = useWorkspace();
  const [activeTab, setActiveTab] = useState<"invite" | "sent">(initialTab);

  // Form state
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"MEMBER" | "ADMIN" | "GUEST">("MEMBER");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invitationToken, setInvitationToken] = useState<string | null>(null);
  const [deliveryInfo, setDeliveryInfo] = useState<{ delivered?: boolean; provider?: string; resent?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  // Sent invitations list state
  const [sentInvitations, setSentInvitations] = useState<any[]>([]);
  const [loadingSent, setLoadingSent] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const loadSentInvitations = useCallback(async () => {
    if (!currentWorkspace) return;
    setLoadingSent(true);
    try {
      const data = await apiClient.listWorkspaceInvitations(currentWorkspace.id);
      setSentInvitations(data || []);
    } catch (err: any) {
      console.error("Failed to load sent invitations:", err);
    } finally {
      setLoadingSent(false);
    }
  }, [currentWorkspace]);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    loadSentInvitations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    if (!currentWorkspace) {
      setError("Please create or select a workspace first before inviting members.");
      return;
    }

    setLoading(true);
    setError(null);
    setInvitationToken(null);
    setDeliveryInfo(null);
    try {
      const inv = await apiClient.createWorkspaceInvitation(
        currentWorkspace.id,
        email.trim(),
        role,
      );
      setDeliveryInfo({
        delivered: inv?.emailDelivered,
        provider: inv?.emailProvider,
        resent: inv?.resent,
      });
      if (inv?.token) {
        setInvitationToken(inv.token);
      } else {
        alert("Invitation email sent successfully!");
      }
      loadSentInvitations();
    } catch (err: any) {
      setError(err.message || "Failed to create invitation");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async (inv: any) => {
    if (!currentWorkspace) return;
    setResendingId(inv.id);
    try {
      const updated = await apiClient.resendWorkspaceInvitation(currentWorkspace.id, inv.id);
      if (updated?.token) {
        setEmail(inv.email);
        setInvitationToken(updated.token);
        setDeliveryInfo({
          delivered: updated.emailDelivered,
          provider: updated.emailProvider,
          resent: true,
        });
        setActiveTab("invite");
      }
      loadSentInvitations();
    } catch (err: any) {
      alert("Failed to resend invitation: " + err.message);
    } finally {
      setResendingId(null);
    }
  };

  const handleRevoke = async (invitationId: string) => {
    if (!currentWorkspace) return;
    if (!confirm("Are you sure you want to cancel and revoke this invitation? The recipient will no longer be able to use it.")) {
      return;
    }
    setRevokingId(invitationId);
    try {
      await apiClient.revokeWorkspaceInvitation(currentWorkspace.id, invitationId);
      setSentInvitations((prev) => prev.filter((i) => i.id !== invitationId));
    } catch (err: any) {
      alert("Failed to revoke invitation: " + err.message);
    } finally {
      setRevokingId(null);
    }
  };

  const handleCopyLink = () => {
    if (!invitationToken || !currentWorkspace) return;
    const acceptUrl = `${window.location.origin}/accept-invite?token=${invitationToken}&workspaceId=${currentWorkspace.id}`;
    navigator.clipboard.writeText(acceptUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
              {currentWorkspace?.name ? `Invite to ${currentWorkspace.name}` : "Workspace Invitations"}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-6 bg-slate-50/50 dark:bg-slate-950/40">
          <button
            onClick={() => setActiveTab("invite")}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === "invite"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Send className="w-3.5 h-3.5" /> Send New Invite
          </button>
          <button
            onClick={() => {
              setActiveTab("sent");
              loadSentInvitations();
            }}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === "sent"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Sent Invitations
            {sentInvitations.length > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                {sentInvitations.length}
              </span>
            )}
          </button>
        </div>

        {/* Tab 1: Send New Invite */}
        {activeTab === "invite" && (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 flex-1 overflow-y-auto">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-medium">
                {error}
              </div>
            )}

            {invitationToken ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs">
                  <p className="font-bold">
                    {deliveryInfo?.resent ? "Invitation refreshed & resent!" : "Invitation created!"}
                  </p>
                  <p className="mt-1">
                    {deliveryInfo?.delivered && deliveryInfo.provider !== "console"
                      ? `Email dispatched to ${email} via ${deliveryInfo.provider}.`
                      : deliveryInfo?.provider === "console"
                        ? `Email provider not configured (dev simulation mode) — share this invite link directly with ${email}:`
                        : `Share this invitation link directly with ${email}:`}
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={`${window.location.origin}/accept-invite?token=${invitationToken}&workspaceId=${currentWorkspace?.id}`}
                      className="flex-1 bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-800 rounded-lg p-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setInvitationToken(null);
                      setEmail("");
                    }}
                    className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Invite Another Person
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#4F46E5]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Workspace Role
                  </label>
                  <div className="relative">
                    <Shield className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <select
                      value={role}
                      onChange={(e: any) => setRole(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#4F46E5]"
                    >
                      <option value="MEMBER">Member (Full access to public channels)</option>
                      <option value="ADMIN">Admin (Can manage workspace & members)</option>
                      <option value="GUEST">Guest (Limited access)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !email}
                    className="px-5 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    {loading ? "Sending..." : "Send Invitation"}
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* Tab 2: Sent Invitations List */}
        {activeTab === "sent" && (
          <div className="p-6 flex-1 overflow-y-auto space-y-3">
            {loadingSent ? (
              <div className="flex flex-col items-center justify-center py-10 text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400 mb-2" />
                <p className="text-xs">Loading sent invitations...</p>
              </div>
            ) : sentInvitations.length === 0 ? (
              <div className="text-center py-10 px-4 space-y-2">
                <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                  <Clock className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  No Pending Sent Invitations
                </p>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  When you send invitations to new team members, they will appear here until they join or are revoked.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2 font-medium">
                  Active invitations awaiting acceptance:
                </p>
                {sentInvitations.map((inv) => {
                  const isRevoking = revokingId === inv.id;
                  const inviterName =
                    inv.inviter?.displayName || inv.inviter?.email || "Workspace Admin";
                  return (
                    <div
                      key={inv.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">
                            {inv.email}
                          </span>
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 uppercase">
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
                            <span className="text-[10px] text-slate-400">({inv.inviter.email})</span>
                          )}
                        </div>

                        <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Sent {new Date(inv.createdAt).toLocaleDateString()}
                          {inv.expiresAt && (
                            <span>• Expires {new Date(inv.expiresAt).toLocaleDateString()}</span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => handleResend(inv)}
                          disabled={isRevoking || resendingId === inv.id}
                          title="Rotate token and resend invitation"
                          className="px-2.5 py-1.5 text-indigo-600 hover:text-white hover:bg-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/50 rounded-lg transition-colors cursor-pointer flex items-center gap-1 text-xs font-semibold disabled:opacity-50"
                        >
                          {resendingId === inv.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <>
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Resend</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevoke(inv.id)}
                          disabled={isRevoking}
                          title="Remove and cancel this invitation"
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
  );
};
