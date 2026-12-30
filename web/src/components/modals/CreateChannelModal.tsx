"use client";

import React, { useState } from "react";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useRouter } from "next/navigation";

interface CreateChannelModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreateChannelModal: React.FC<CreateChannelModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { createChannel, currentWorkspace } = useWorkspace();
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const formattedName = name
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9_-]/g, "");

      const newChan = await createChannel(
        formattedName,
        topic.trim() || undefined,
        isPrivate ? "PRIVATE" : "PUBLIC",
      );

      setName("");
      setTopic("");
      setIsPrivate(false);
      onClose();
      router.push(`/${currentWorkspace?.id}/channels/${newChan.id}`);
    } catch (err: any) {
      setError(err.message || "Failed to create channel");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create a channel"
      description="Channels are where your team communicates. They’re best when organized around a topic."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs rounded-lg border border-rose-200">
            {error}
          </div>
        )}

        <Input
          label="Name"
          placeholder="e.g. plan-launch"
          value={name}
          onChange={(e) => setName(e.target.value)}
          helperText="Lowercase, numbers, and hyphens only."
          required
        />

        <Input
          label="Topic (optional)"
          placeholder="What's this channel about?"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />

        {/* Private toggle */}
        <div className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850">
          <input
            id="private-checkbox"
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5]"
          />
          <label htmlFor="private-checkbox" className="text-xs select-none">
            <span className="font-bold text-slate-900 dark:text-slate-100 block">
              Make private
            </span>
            <span className="text-slate-500">
              When a channel is private, it can only be viewed or joined by
              invitation.
            </span>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button type="submit" loading={loading} disabled={!name.trim()}>
            Create Channel
          </Button>
        </div>
      </form>
    </Modal>
  );
};
