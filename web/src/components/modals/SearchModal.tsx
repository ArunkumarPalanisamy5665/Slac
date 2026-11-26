"use client";

import React, { useState, useEffect } from "react";
import { Search, Hash, Lock, MessageSquare, User as UserIcon, X, ArrowRight } from "lucide-react";
import { apiClient } from "../../lib/api-client";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useRouter } from "next/navigation";
import { Avatar } from "../ui/Avatar";
import { formatTime } from "../../lib/utils";

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{
    channels: any[];
    messages: any[];
    members: any[];
  } | null>(null);

  const { currentWorkspace, createDirectMessage } = useWorkspace();
  const router = useRouter();

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setResults(null);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleSearch = async (val: string) => {
    setQuery(val);
    const trimmed = val.trim();
    if (!trimmed || !currentWorkspace) {
      setResults(null);
      return;
    }

    setLoading(true);
    try {
      const data = await apiClient.searchWorkspace(currentWorkspace.id, trimmed);
      setResults(data);
    } catch (err) {
      console.error("Search failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectChannel = (channelId: string) => {
    onClose();
    router.push(`/${currentWorkspace?.id}/channels/${channelId}`);
  };

  const handleSelectMessage = (msg: any) => {
    onClose();
    const chId = msg.channelId || msg.channel?.id;
    const convId = msg.conversationId || msg.conversation?.id;
    if (chId) {
      router.push(`/${currentWorkspace?.id}/channels/${chId}?highlightMessageId=${msg.id}`);
    } else if (convId) {
      router.push(`/${currentWorkspace?.id}/conversations/${convId}?highlightMessageId=${msg.id}`);
    }
  };

  const handleSelectMember = async (member: any) => {
    onClose();
    try {
      const conv = await createDirectMessage(member.userId || member.user?.id);
      router.push(`/${currentWorkspace?.id}/conversations/${conv.id}`);
    } catch (err: any) {
      alert("Failed to start conversation: " + err.message);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Search Input Bar */}
        <div className="relative border-b border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
          <Search className="w-5 h-5 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder={`Search channels, messages, and members in ${currentWorkspace?.name || "workspace"}...`}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
          />
          {loading && <span className="text-xs text-purple-600 animate-pulse">Searching...</span>}
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Results Container */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {!results && !loading && (
            <div className="text-center py-12 text-slate-400 text-xs">
              Type keywords above to search messages, channels, and team members.
            </div>
          )}

          {results && (
            <>
              {/* Channels */}
              {results.channels && results.channels.length > 0 && (
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-2 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5" /> Channels ({results.channels.length})
                  </h4>
                  <div className="space-y-1">
                    {results.channels.map((ch) => (
                      <button
                        key={ch.id}
                        onClick={() => handleSelectChannel(ch.id)}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 flex items-center justify-between text-xs transition-colors group cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          {ch.type === "PRIVATE" ? (
                            <Lock className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <Hash className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {ch.name}
                          </span>
                          {ch.topic && (
                            <span className="text-slate-400 truncate max-w-xs">
                              — {ch.topic}
                            </span>
                          )}
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Members */}
              {results.members && results.members.length > 0 && (
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-2 flex items-center gap-1.5">
                    <UserIcon className="w-3.5 h-3.5" /> People ({results.members.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {results.members.map((m) => {
                      const u = m.user || m;
                      return (
                        <button
                          key={m.id || u.id}
                          onClick={() => handleSelectMember(m)}
                          className="text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 flex items-center gap-2.5 text-xs transition-colors cursor-pointer border border-slate-100 dark:border-slate-800/60"
                        >
                          <Avatar name={u.displayName || u.email} src={u.avatarUrl} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {u.displayName}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">{u.email}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Messages */}
              {results.messages && results.messages.length > 0 && (
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-2 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" /> Messages ({results.messages.length})
                  </h4>
                  <div className="space-y-2">
                    {results.messages.map((msg) => (
                      <button
                        key={msg.id}
                        onClick={() => handleSelectMessage(msg)}
                        className="w-full text-left p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-slate-100 dark:border-slate-800/60 text-xs transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {msg.author?.displayName || "Member"}
                          </span>
                          <span className="text-slate-400 font-mono text-[10px]">
                            {msg.channel ? `#${msg.channel.name}` : "Direct Message"} •{" "}
                            {formatTime(msg.createdAt)}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {msg.content}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.channels.length === 0 &&
                results.members.length === 0 &&
                results.messages.length === 0 && (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    No results found for &quot;{query}&quot;.
                  </div>
                )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
