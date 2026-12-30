"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Hash,
  Lock,
  Archive,
  LockKeyhole,
  Unlock,
  Trash2,
  LogOut,
  UserPlus,
  X,
  Edit3,
  Check,
  Shield,
} from "lucide-react";
import { apiClient } from "../../lib/api-client";
import { Channel, ChannelMember, WorkspaceMember } from "../../lib/types";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { Avatar } from "../ui/Avatar";
import { useRouter } from "next/navigation";

interface ChannelDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  channel: Channel;
  onChannelUpdated: (updated: Channel) => void;
}

export const ChannelDetailsModal: React.FC<ChannelDetailsModalProps> = ({
  isOpen,
  onClose,
  channel,
  onChannelUpdated,
}) => {
  const { currentWorkspace, refreshChannels } = useWorkspace();
  const { user } = useAuth();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<"about" | "members">("about");
  const [members, setMembers] = useState<ChannelMember[]>([]);
  const [allWorkspaceMembers, setAllWorkspaceMembers] = useState<
    WorkspaceMember[]
  >([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [isEditingTopic, setIsEditingTopic] = useState(false);
  const [topic, setTopic] = useState(channel.topic || "");
  const [isSavingTopic, setIsSavingTopic] = useState(false);
  const [selectedAddUserId, setSelectedAddUserId] = useState("");
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);

  const channelId = channel?.id;
  const workspaceId = channel?.workspaceId || currentWorkspace?.id;

  const loadData = useCallback(async () => {
    if (!channelId) return;
    setLoadingMembers(true);
    try {
      const chanMembersPromise = apiClient.getChannelMembers(channelId);
      const wsMembersPromise = workspaceId
        ? apiClient.getWorkspaceMembers(workspaceId).catch(() => [])
        : Promise.resolve([]);
      const [chanMembers, wsMembers] = await Promise.all([
        chanMembersPromise,
        wsMembersPromise,
      ]);
      setMembers(chanMembers || []);
      setAllWorkspaceMembers(wsMembers || []);
    } catch (err) {
      console.error("Failed to load channel members:", err);
    } finally {
      setLoadingMembers(false);
    }
  }, [channelId, workspaceId]);

  useEffect(() => {
    if (isOpen) {
      setTopic(channel.topic || "");
      loadData();
    }
  }, [isOpen, channel, loadData]);

  if (!isOpen) return null;

  const currentMember = members.find(
    (m) => (m.userId || (m as any).user?.id) === user?.id,
  );
  const isChannelAdmin =
    currentMember?.role === "ADMIN" ||
    currentWorkspace?.role === "OWNER" ||
    currentWorkspace?.role === "ADMIN";

  const canAddMembers = isChannelAdmin;

  const handleSaveTopic = async () => {
    setIsSavingTopic(true);
    try {
      const updated = await apiClient.updateChannel(channel.id, { topic });
      onChannelUpdated(updated);
      setIsEditingTopic(false);
    } catch (err: any) {
      alert("Failed to update topic: " + err.message);
    } finally {
      setIsSavingTopic(false);
    }
  };

  const handleAddMember = async () => {
    if (!selectedAddUserId) return;
    setIsAddingMember(true);
    try {
      await apiClient.addChannelMember(channel.id, selectedAddUserId);
      setSelectedAddUserId("");
      await loadData();
      refreshChannels();
    } catch (err: any) {
      alert("Failed to add member: " + err.message);
    } finally {
      setIsAddingMember(false);
    }
  };

  const handleRemoveMember = async (targetUserId: string, name: string) => {
    if (!confirm(`Remove ${name} from #${channel.name}?`)) return;
    try {
      await apiClient.removeChannelMember(channel.id, targetUserId);
      setMembers((prev) => prev.filter((m) => m.userId !== targetUserId));
    } catch (err: any) {
      alert("Failed to remove member: " + err.message);
    }
  };

  const handleUpdateRole = async (
    targetUserId: string,
    newRole: "ADMIN" | "MEMBER",
  ) => {
    setUpdatingRoleId(targetUserId);
    try {
      await apiClient.updateChannelMemberRole(channel.id, targetUserId, newRole);
      setMembers((prev) =>
        prev.map((m) =>
          m.userId === targetUserId ? { ...m, role: newRole } : m,
        ),
      );
    } catch (err: any) {
      alert("Failed to update member role: " + err.message);
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleToggleLock = async () => {
    try {
      if (channel.isLocked) {
        await apiClient.unlockChannel(channel.id);
        onChannelUpdated({ ...channel, isLocked: false });
      } else {
        await apiClient.lockChannel(channel.id);
        onChannelUpdated({ ...channel, isLocked: true });
      }
    } catch (err: any) {
      alert("Failed to toggle lock: " + err.message);
    }
  };

  const handleToggleArchive = async () => {
    try {
      if (channel.isArchived) {
        await apiClient.unarchiveChannel(channel.id);
        onChannelUpdated({ ...channel, isArchived: false });
      } else {
        await apiClient.archiveChannel(channel.id);
        onChannelUpdated({ ...channel, isArchived: true });
      }
      refreshChannels();
    } catch (err: any) {
      alert("Failed to toggle archive: " + err.message);
    }
  };

  const handleLeaveChannel = async () => {
    if (!confirm(`Are you sure you want to leave #${channel.name}?`)) return;
    try {
      await apiClient.leaveChannel(channel.id);
      onClose();
      refreshChannels();
      router.push(`/${currentWorkspace?.id}`);
    } catch (err: any) {
      alert("Failed to leave channel: " + err.message);
    }
  };

  const handleDeleteChannel = async () => {
    if (
      !confirm(
        `Are you sure you want to permanently delete #${channel.name}? All messages will be archived according to retention policy.`,
      )
    ) {
      return;
    }
    try {
      await apiClient.deleteChannel(channel.id);
      onClose();
      refreshChannels();
      router.push(`/${currentWorkspace?.id}`);
    } catch (err: any) {
      alert("Failed to delete channel: " + err.message);
    }
  };

  // Find workspace members not already in this channel
  const eligibleMembers = allWorkspaceMembers.filter((wm) => {
    const wmId = wm.userId || (wm as any).user?.id || wm.id;
    return !members.some(
      (cm) => (cm.userId || (cm as any).user?.id) === wmId,
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {channel.type === "PRIVATE" ? (
              <Lock className="w-5 h-5 text-slate-500" />
            ) : (
              <Hash className="w-5 h-5 text-slate-500" />
            )}
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
              {channel.name}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-6">
          <button
            onClick={() => setActiveTab("about")}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === "about"
                ? "border-[#4F46E5] text-[#4F46E5] dark:text-purple-400"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            About
          </button>
          <button
            onClick={() => setActiveTab("members")}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === "members"
                ? "border-[#4F46E5] text-[#4F46E5] dark:text-purple-400"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            Members ({members.length})
          </button>
        </div>

        {/* Tab 1: About */}
        {activeTab === "about" && (
          <div className="p-6 space-y-6 overflow-y-auto">
            {/* Topic Section */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Topic
                </span>
                {isChannelAdmin && !isEditingTopic && (
                  <button
                    onClick={() => setIsEditingTopic(true)}
                    className="text-[11px] text-purple-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                )}
              </div>
              {isEditingTopic ? (
                <div className="space-y-2">
                  <textarea
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    rows={2}
                    className="w-full text-xs p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none"
                    placeholder="Add a channel topic..."
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleSaveTopic}
                      disabled={isSavingTopic}
                      className="px-3 py-1 rounded bg-[#4F46E5] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" /> Save
                    </button>
                    <button
                      onClick={() => setIsEditingTopic(false)}
                      className="px-3 py-1 rounded bg-slate-200 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {channel.topic || "No topic set for this channel."}
                </p>
              )}
            </div>

            {/* Attributes / Badges */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 block font-medium">Type</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 block">
                  {channel.type === "PRIVATE" ? "Private Channel" : "Public Channel"}
                </span>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 block font-medium">Status</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 block">
                  {channel.isArchived
                    ? "Archived"
                    : channel.isLocked
                    ? "Locked (Read-Only)"
                    : "Active"}
                </span>
              </div>
            </div>

            {/* Actions for Admins / Members */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {isChannelAdmin && (
                <>
                  <button
                    onClick={handleToggleLock}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    {channel.isLocked ? (
                      <>
                        <Unlock className="w-4 h-4 text-emerald-600" />
                        <span>Unlock Channel (Allow messaging)</span>
                      </>
                    ) : (
                      <>
                        <LockKeyhole className="w-4 h-4 text-amber-600" />
                        <span>Lock Channel (Make read-only)</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={handleToggleArchive}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Archive className="w-4 h-4 text-slate-500" />
                    <span>{channel.isArchived ? "Unarchive Channel" : "Archive Channel"}</span>
                  </button>
                </>
              )}

              <button
                onClick={handleLeaveChannel}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Leave Channel</span>
              </button>

              {isChannelAdmin && (
                <button
                  onClick={handleDeleteChannel}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Channel</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Members */}
        {activeTab === "members" && (
          <div className="p-6 space-y-4 overflow-y-auto flex-1 flex flex-col">
            {/* Add Member form for channel members & admins */}
            {canAddMembers && (
              <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-[#4F46E5] dark:text-purple-400" />
                    Add people to #{channel.name}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {eligibleMembers.length} available
                  </span>
                </div>

                {eligibleMembers.length > 0 ? (
                  <div className="flex gap-2">
                    <select
                      value={selectedAddUserId}
                      onChange={(e) => setSelectedAddUserId(e.target.value)}
                      className="flex-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-purple-500"
                    >
                      <option value="">Select workspace member to add...</option>
                      {eligibleMembers.map((em) => {
                        const u = em.user || (em as any);
                        const emId = em.userId || em.user?.id || em.id;
                        return (
                          <option key={emId} value={emId}>
                            {u.displayName || u.email} ({u.email || "Member"})
                          </option>
                        );
                      })}
                    </select>
                    <button
                      onClick={handleAddMember}
                      disabled={!selectedAddUserId || isAddingMember}
                      className="px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {isAddingMember ? "Adding..." : "Add"}
                    </button>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 py-1 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    All workspace members are already in this channel.
                  </div>
                )}
              </div>
            )}

            {/* Members List */}
            <div className="flex-1 overflow-y-auto space-y-2">
              {loadingMembers ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  Loading channel members...
                </div>
              ) : members.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  No members found.
                </div>
              ) : (
                members.map((m) => {
                  const u = m.user;
                  const isSelf = u.id === user?.id;
                  return (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl border border-slate-100 dark:border-slate-800/60 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u.displayName || u.email} src={u.avatarUrl} size="sm" />
                        <div>
                          <p className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                            {u.displayName} {isSelf && "(You)"}
                          </p>
                          <p className="text-[10px] text-slate-400">{u.email}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isChannelAdmin && !isSelf ? (
                          <select
                            value={m.role}
                            disabled={updatingRoleId === m.userId}
                            onChange={(e) =>
                              handleUpdateRole(
                                m.userId,
                                e.target.value as "ADMIN" | "MEMBER",
                              )
                            }
                            className="text-[11px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-300 font-semibold focus:outline-none focus:ring-1 focus:ring-[#0084ff] cursor-pointer disabled:opacity-50"
                          >
                            <option value="MEMBER">Member</option>
                            <option value="ADMIN">Admin</option>
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                            {m.role === "ADMIN" && (
                              <Shield className="w-3 h-3 text-[#0084ff]" />
                            )}
                            {m.role}
                          </span>
                        )}
                        {isChannelAdmin && !isSelf && (
                          <button
                            onClick={() => handleRemoveMember(m.userId, u.displayName)}
                            className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer rounded"
                            title="Remove from channel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
