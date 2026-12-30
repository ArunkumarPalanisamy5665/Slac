"use client";

import React, { useState } from "react";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Avatar } from "../ui/Avatar";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

interface NewDirectMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NewDirectMessageModal: React.FC<NewDirectMessageModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    members,
    createDirectMessage,
    createGroupConversation,
    currentWorkspace,
    refreshMembers,
  } = useWorkspace();
  const { user } = useAuth();
  const { userStatuses } = useSocket();
  const [search, setSearch] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [groupName, setGroupName] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  React.useEffect(() => {
    if (isOpen) {
      refreshMembers();
      setSelectedUserIds([]);
      setGroupName("");
      setSearch("");
    }
  }, [isOpen, refreshMembers]);

  // Filter out current user from potential DM candidates
  const candidates = members.filter(
    (m) =>
      m.userId !== user?.id &&
      (m.user?.displayName?.toLowerCase().includes(search.toLowerCase()) ||
        m.user?.email?.toLowerCase().includes(search.toLowerCase())),
  );

  const toggleSelectUser = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleStartConversation = async () => {
    if (selectedUserIds.length === 0) return;
    setLoading(true);
    try {
      if (selectedUserIds.length === 1) {
        const conv = await createDirectMessage(selectedUserIds[0]);
        onClose();
        router.push(`/${currentWorkspace?.id}/conversations/${conv.id}`);
      } else {
        const conv = await createGroupConversation(
          selectedUserIds,
          groupName.trim() || undefined,
        );
        onClose();
        router.push(`/${currentWorkspace?.id}/conversations/${conv.id}`);
      }
    } catch (err: any) {
      alert(err.message || "Failed to start conversation");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={selectedUserIds.length > 1 ? "New Group Message" : "Direct Messages"}
      description={
        selectedUserIds.length > 1
          ? "Create a group conversation with multiple teammates."
          : "Start a 1-on-1 or multi-person group conversation."
      }
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search teammates by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {selectedUserIds.length > 1 && (
          <div>
            <Input
              placeholder="Group name (e.g. Design Sync, Sprint Team)..."
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            />
          </div>
        )}

        <div className="max-h-60 overflow-y-auto space-y-1 divide-y divide-slate-100 dark:divide-slate-800">
          {candidates.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              No teammates found matching &quot;{search}&quot;.
            </div>
          ) : (
            candidates.map((m) => {
              const isSelected = selectedUserIds.includes(m.userId);
              return (
                <button
                  key={m.userId}
                  type="button"
                  disabled={loading}
                  onClick={() => toggleSelectUser(m.userId)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-lg transition-colors text-left cursor-pointer group ${
                    isSelected
                      ? "bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}} // handled by parent button click
                    className="rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5] pointer-events-none"
                  />
                  <Avatar
                    name={m.user?.displayName}
                    size="md"
                    status={userStatuses[m.userId]?.presence || "OFFLINE"}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-[#4F46E5] dark:group-hover:text-indigo-400 transition-colors truncate">
                      {m.user?.displayName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {m.user?.email} • {m.role}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {selectedUserIds.length > 0 && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-end">
            <button
              type="button"
              disabled={loading}
              onClick={handleStartConversation}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#4F46E5] text-white hover:bg-[#4338CA] transition-colors cursor-pointer"
            >
              {loading
                ? "Starting..."
                : selectedUserIds.length > 1
                  ? `Start Group Conversation (${selectedUserIds.length})`
                  : "Start Direct Message"}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
};
