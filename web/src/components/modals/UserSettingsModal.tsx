"use client";

import React, { useState, useRef, useEffect } from "react";
import { Settings, Check, X, Eye, Upload, Camera, Trash2, Link as LinkIcon } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { apiClient } from "../../lib/api-client";
import { Avatar } from "../ui/Avatar";

interface UserSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UserSettingsModal: React.FC<UserSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { user, refreshProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [statusText, setStatusText] = useState(user?.statusText || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || "");

  const [showOnlinePresence, setShowOnlinePresence] = useState(
    (user as any)?.privacySetting?.showOnlinePresence ?? true
  );
  const [showReadReceipts, setShowReadReceipts] = useState(
    (user as any)?.privacySetting?.showReadReceipts ?? true
  );

  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync state dynamically when modal opens
  useEffect(() => {
    if (isOpen) {
      setDisplayName(user?.displayName || "");
      setStatusText(user?.statusText || "");
      setAvatarUrl(user?.avatarUrl || "");
      setShowOnlinePresence((user as any)?.privacySetting?.showOnlinePresence ?? true);
      setShowReadReceipts((user as any)?.privacySetting?.showReadReceipts ?? true);
      setError(null);
      setSuccess(false);
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (JPG, PNG, WebP, GIF).");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Image file is too large. Please select an image under 10MB.");
      return;
    }

    setError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Optimize and resize to max 400x400 for fast loading and low storage footprint
        const canvas = document.createElement("canvas");
        const MAX_DIM = 400;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_DIM) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          }
        } else {
          if (height > MAX_DIM) {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
          setAvatarUrl(dataUrl);
        } else {
          setAvatarUrl(event.target?.result as string);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);

    // Reset input so re-selecting same file triggers onChange
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      await Promise.all([
        apiClient.updateUserProfile({
          displayName: displayName.trim(),
          statusText: statusText.trim(),
          avatarUrl: avatarUrl.trim() || undefined,
        }),
        apiClient.updateUserPrivacy({
          showOnlinePresence,
          showReadReceipts,
        }),
      ]);

      // Immediately refresh user in AuthContext so avatars update everywhere
      await refreshProfile();

      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err: any) {
      setError(err.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#4F46E5] dark:text-purple-400" />
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
              Profile & Preferences
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSave} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}

          {success && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5">
              <Check className="w-4 h-4" /> Profile updated successfully!
            </div>
          )}

          {/* Profile Picture Upload & Preview */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800/80">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
              Profile Photo
            </label>
            <div className="flex items-center gap-4">
              <div className="relative group flex-shrink-0">
                <Avatar
                  name={displayName || user?.displayName || user?.email}
                  src={avatarUrl}
                  size="xl"
                  className="w-16 h-16 shadow-md border-2 border-white dark:border-slate-800 rounded-2xl"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload from computer"
                  className="absolute inset-0 bg-black/45 rounded-2xl flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white cursor-pointer"
                >
                  <Camera className="w-5 h-5 mb-0.5" />
                  <span className="text-[10px] font-bold">Change</span>
                </button>
              </div>

              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#4F46E5] dark:text-purple-300 bg-purple-100 dark:bg-purple-950/60 hover:bg-purple-200 dark:hover:bg-purple-900/60 rounded-lg transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload from computer
                  </button>

                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl("")}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                      title="Remove avatar photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>

                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <LinkIcon className="w-3.5 h-3.5" />
                  </div>
                  <input
                    id="profile-avatar-url-input"
                    type="url"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="Or paste online image URL..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#4F46E5]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="profile-display-name-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Display Name
            </label>
            <input
              id="profile-display-name-input"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#4F46E5]"
            />
          </div>

          <div>
            <label htmlFor="profile-status-text-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Status Message
            </label>
            <input
              id="profile-status-text-input"
              type="text"
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="e.g. In a meeting 📅 or Focused 🎧"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#4F46E5]"
            />
          </div>

          {/* Privacy Toggles */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-slate-400" /> Privacy & Presence
            </h4>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-600 dark:text-slate-400">
                Show online presence to workspace members
              </span>
              <input
                type="checkbox"
                checked={showOnlinePresence}
                onChange={(e) => setShowOnlinePresence(e.target.checked)}
                className="rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5]"
              />
            </label>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-600 dark:text-slate-400">
                Send read receipts when viewing messages
              </span>
              <input
                type="checkbox"
                checked={showReadReceipts}
                onChange={(e) => setShowReadReceipts(e.target.checked)}
                className="rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5]"
              />
            </label>
          </div>

          <div className="pt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !displayName.trim()}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
