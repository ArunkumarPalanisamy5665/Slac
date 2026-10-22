"use client";

import React, { useState } from "react";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Avatar } from "../ui/Avatar";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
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
  const { members, createDirectMessage, currentWorkspace } = useWorkspace();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // Filter out current user from potential DM candidates
  const candidates = members.filter(
    (m) =>
      m.userId !== user?.id &&
      (m.user?.displayName?.toLowerCase().includes(search.toLowerCase()) ||
        m.user?.email?.toLowerCase().includes(search.toLowerCase())),
  );

  const handleStartDM = async (recipientId: string) => {
    setLoading(true);
    try {
      const conv = await createDirectMessage(recipientId);
      onClose();
      router.push(`/${currentWorkspace?.id}/conversations/${conv.id}`);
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
      title="Direct Messages"
      description="Start a private conversation with any teammate in this workspace."
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Type the name or email of a teammate..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="max-h-60 overflow-y-auto space-y-1 divide-y divide-slate-100 dark:divide-slate-800">
          {candidates.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              No teammates found matching &quot;{search}&quot;.
            </div>
          ) : (
            candidates.map((m) => (
              <button
                key={m.userId}
                disabled={loading}
                onClick={() => handleStartDM(m.userId)}
                className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer group"
              >
                <Avatar
                  name={m.user?.displayName}
                  size="md"
                  status="ONLINE"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-[#4A154B] dark:group-hover:text-indigo-400 transition-colors truncate">
                    {m.user?.displayName}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {m.user?.email} • {m.role}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
};
