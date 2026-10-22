"use client";

import React, { useState } from "react";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useWorkspace } from "../../context/WorkspaceContext";

interface CreateWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreateWorkspaceModal: React.FC<CreateWorkspaceModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { createWorkspace } = useWorkspace();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNameChange = (val: string) => {
    setName(val);
    const autoSlug = val
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9_-]/g, "");
    setSlug(autoSlug);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) return;

    setLoading(true);
    setError(null);
    try {
      await createWorkspace(name.trim(), slug.trim());
      setName("");
      setSlug("");
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to create workspace");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create a new workspace"
      description="Workspaces represent companies, teams, or projects. You will be assigned as Workspace Owner."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs rounded-lg border border-rose-200">
            {error}
          </div>
        )}

        <Input
          label="Workspace Name"
          placeholder="e.g. Acme Corporation"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          required
        />

        <Input
          label="Workspace Slug / URL"
          placeholder="e.g. acme-corp"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          helperText="Unique identifier used in URLs."
          required
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            loading={loading}
            disabled={!name.trim() || !slug.trim()}
          >
            Create Workspace
          </Button>
        </div>
      </form>
    </Modal>
  );
};
