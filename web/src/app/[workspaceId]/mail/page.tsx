"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Mail,
  Inbox,
  Send,
  Users,
  CheckCircle2,
  Plus,
  Search,
  Loader2,
  X,
  StickyNote,
  RefreshCw,
  ArrowRightLeft,
} from "lucide-react";
import { useWorkspace } from "../../../context/WorkspaceContext";
import { useSocket } from "../../../context/SocketContext";
import { apiClient } from "../../../lib/api-client";
import { VoiceDictationButton } from "../../../components/ui/VoiceDictationButton";

type MailFolder = "inbox" | "shared" | "assigned" | "sent" | "closed";

export default function MailWorkspacePage() {
  const { currentWorkspace, members, channels } = useWorkspace();
  const { socket } = useSocket();
  const workspaceId = currentWorkspace?.id;

  const [activeFolder, setActiveFolder] = useState<MailFolder>("inbox");
  const [searchQuery, setSearchQuery] = useState("");
  const [threads, setThreads] = useState<any[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [activeThread, setActiveThread] = useState<any | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reply / Note state
  const [replyText, setReplyText] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  // Compose Modal state
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [sendingCompose, setSendingCompose] = useState(false);

  const loadThreads = useCallback(async () => {
    if (!workspaceId) return;
    setLoadingThreads(true);
    setError(null);
    try {
      const data = await apiClient.listMailThreads(
        workspaceId,
        activeFolder,
        searchQuery.trim() || undefined,
      );
      setThreads(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load mail threads");
    } finally {
      setLoadingThreads(false);
    }
  }, [workspaceId, activeFolder, searchQuery]);

  const loadThread = useCallback(
    async (threadId: string) => {
      if (!workspaceId) return;
      setLoadingThread(true);
      try {
        const data = await apiClient.getMailThread(workspaceId, threadId);
        setActiveThread(data);
        if (data?.isUnread) {
          await apiClient.updateMailThread(workspaceId, threadId, { isUnread: false });
          setThreads((prev) =>
            prev.map((t) => (t.id === threadId ? { ...t, isUnread: false } : t)),
          );
        }
      } catch (err: any) {
        setError(err?.message || "Failed to open email thread");
      } finally {
        setLoadingThread(false);
      }
    },
    [workspaceId],
  );

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (selectedThreadId) {
      void loadThread(selectedThreadId);
    } else {
      setActiveThread(null);
    }
  }, [selectedThreadId, loadThread]);

  // Real-time Socket.IO updates for mail:new & mail:updated
  useEffect(() => {
    if (!socket || !workspaceId) return;
    const handleMailEvent = () => {
      void loadThreads();
      if (selectedThreadId) {
        void loadThread(selectedThreadId);
      }
    };
    socket.on("mail:new", handleMailEvent);
    socket.on("mail:updated", handleMailEvent);
    return () => {
      socket.off("mail:new", handleMailEvent);
      socket.off("mail:updated", handleMailEvent);
    };
  }, [socket, workspaceId, selectedThreadId, loadThreads, loadThread]);

  const handleComposeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    const recipients = composeTo
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (recipients.length === 0 || !composeSubject.trim() || !composeBody.trim()) {
      return;
    }
    setSendingCompose(true);
    setError(null);
    try {
      const res = await apiClient.sendMail(workspaceId, {
        to: recipients,
        subject: composeSubject.trim(),
        bodyText: composeBody.trim(),
      });
      setIsComposeOpen(false);
      setComposeTo("");
      setComposeSubject("");
      setComposeBody("");
      await loadThreads();
      if (res?.thread?.id) {
        setSelectedThreadId(res.thread.id);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to send email");
    } finally {
      setSendingCompose(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !selectedThreadId || !replyText.trim()) return;
    setSendingReply(true);
    setError(null);
    try {
      await apiClient.replyMailThread(workspaceId, selectedThreadId, {
        bodyText: replyText.trim(),
        isInternalNote,
      });
      setReplyText("");
      await loadThread(selectedThreadId);
      await loadThreads();
    } catch (err: any) {
      setError(err?.message || "Failed to send reply");
    } finally {
      setSendingReply(false);
    }
  };

  const handleStatusChange = async (status: "OPEN" | "CLOSED") => {
    if (!workspaceId || !selectedThreadId) return;
    await apiClient.updateMailThread(workspaceId, selectedThreadId, { status });
    await loadThread(selectedThreadId);
    await loadThreads();
  };

  const handleAssign = async (assignedToId: string) => {
    if (!workspaceId || !selectedThreadId) return;
    await apiClient.updateMailThread(workspaceId, selectedThreadId, {
      assignedToId: assignedToId || null,
    });
    await loadThread(selectedThreadId);
    await loadThreads();
  };

  const handleEscalateToChannel = async (channelId: string) => {
    if (!workspaceId || !selectedThreadId || !channelId) return;
    setError(null);
    try {
      await apiClient.convertEmailToChannel(workspaceId, selectedThreadId, channelId);
      await loadThread(selectedThreadId);
    } catch (err: any) {
      setError(err?.message || "Failed to escalate email to channel");
    }
  };

  const folders: Array<{ id: MailFolder; label: string; icon: React.ReactNode }> = [
    { id: "inbox", label: "My Inbox", icon: <Inbox className="w-4 h-4" /> },
    { id: "shared", label: "Shared Team Inbox", icon: <Users className="w-4 h-4" /> },
    { id: "assigned", label: "Assigned to Me", icon: <Mail className="w-4 h-4" /> },
    { id: "sent", label: "Sent", icon: <Send className="w-4 h-4" /> },
    { id: "closed", label: "Closed", icon: <CheckCircle2 className="w-4 h-4" /> },
  ];

  return (
    <div className="flex-1 h-full flex bg-slate-50 dark:bg-[#090D16] overflow-hidden">
      {/* Mail Context Sidebar */}
      <aside className="w-60 bg-[#111827] dark:bg-[#0D1321] border-r border-slate-800/80 text-slate-200 flex flex-col flex-shrink-0">
        <div className="h-14 px-4 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Mail className="w-4 h-4 text-teal-400 flex-shrink-0" />
            <span className="font-bold text-sm truncate">Unified Mail</span>
          </div>
          <button
            type="button"
            onClick={() => setIsComposeOpen(true)}
            title="Compose email"
            className="p-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-1 flex-1 overflow-y-auto">
          <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
            {currentWorkspace?.name || "Workspace"}
          </p>
          {folders.map((folder) => {
            const active = activeFolder === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  setActiveFolder(folder.id);
                  setSelectedThreadId(null);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-teal-600/20 text-teal-300 border border-teal-500/30"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                {folder.icon}
                {folder.label}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Thread List Column */}
      <section className="w-80 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 flex flex-col flex-shrink-0">
        <div className="h-14 px-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500">
            <Search className="w-3.5 h-3.5 flex-shrink-0" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search mail..."
              className="w-full bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadThreads()}
            title="Refresh threads"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingThreads ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {loadingThreads && threads.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-teal-500" />
            </div>
          ) : threads.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <Mail className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                No threads in {activeFolder}
              </p>
              <button
                type="button"
                onClick={() => setIsComposeOpen(true)}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Compose your first email
              </button>
            </div>
          ) : (
            threads.map((thread) => {
              const selected = selectedThreadId === thread.id;
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => setSelectedThreadId(thread.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    selected
                      ? "bg-teal-50 dark:bg-teal-950/30 border-l-2 border-teal-500"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs truncate ${
                        thread.isUnread
                          ? "font-bold text-slate-900 dark:text-white"
                          : "font-medium text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {thread.subject}
                    </span>
                    {thread.isUnread && (
                      <span className="w-2 h-2 rounded-full bg-teal-500 flex-shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1">
                    {thread.snippet || "No preview"}
                  </p>
                  <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400">
                    <span className="truncate">{thread.account?.address}</span>
                    <span>{new Date(thread.lastMessageAt).toLocaleDateString()}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Active Thread View */}
      <main className="flex-1 flex flex-col min-w-0">
        {error && (
          <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!activeThread ? (
          <div className="flex-1 flex items-center justify-center p-8 text-center">
            {loadingThread ? (
              <Loader2 className="w-6 h-6 animate-spin text-teal-500" />
            ) : (
              <div className="space-y-3 max-w-sm">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
                  <Inbox className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Select an email thread
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Reply externally, drop private internal team notes, or assign threads from your shared inbox.
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
            <header className="h-14 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {activeThread.subject}
                </h1>
                <p className="text-[11px] text-slate-500 truncate flex items-center gap-1.5">
                  {activeThread.account?.displayName} &lt;{activeThread.account?.address}&gt;
                  {activeThread.linkedChannel && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                      <ArrowRightLeft className="w-2.5 h-2.5" /> #{activeThread.linkedChannel.name}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {channels?.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        void handleEscalateToChannel(e.target.value);
                        e.target.value = "";
                      }
                    }}
                    title="Escalate this email thread into a chat channel"
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium"
                  >
                    <option value="">Escalate to #channel</option>
                    {channels.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        #{ch.name}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={activeThread.assignedToId || ""}
                  onChange={(e) => void handleAssign(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <option value="">Unassigned</option>
                  {members?.map((m: any) => {
                    const id = m.userId || m.user?.id;
                    const name = m.user?.displayName || m.user?.email || "Member";
                    return (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    void handleStatusChange(
                      activeThread.status === "CLOSED" ? "OPEN" : "CLOSED",
                    )
                  }
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                >
                  {activeThread.status === "CLOSED" ? "Reopen" : "Close"}
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {activeThread.messages?.map((msg: any) => {
                const isNote = msg.direction === "INTERNAL_NOTE";
                const isOutbound = msg.direction === "OUTBOUND";
                return (
                  <div
                    key={msg.id}
                    className={`rounded-2xl p-4 border text-sm ${
                      isNote
                        ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60"
                        : isOutbound
                          ? "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/70 dark:border-indigo-900/50"
                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        {isNote && <StickyNote className="w-3.5 h-3.5 text-amber-500" />}
                        {isNote
                          ? `Internal Note • ${msg.author?.displayName || "Team"}`
                          : msg.fromAddress}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(msg.sentAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {msg.bodyText}
                    </p>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleReplySubmit}
              className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsInternalNote(false)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      !isInternalNote
                        ? "bg-teal-600 text-white"
                        : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    Reply Externally
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsInternalNote(true)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      isInternalNote
                        ? "bg-amber-500 text-white"
                        : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    Internal Team Note
                  </button>
                </div>
                <VoiceDictationButton
                  onTranscript={(text) =>
                    setReplyText((prev) => (prev ? `${prev} ${text}` : text))
                  }
                />
              </div>
              <textarea
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={
                  isInternalNote
                    ? "Write a private note visible only to your workspace..."
                    : "Write your email reply..."
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className={`px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    isInternalNote
                      ? "bg-amber-500 hover:bg-amber-600"
                      : "bg-teal-600 hover:bg-teal-700"
                  }`}
                >
                  {sendingReply ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  {isInternalNote ? "Save Note" : "Send Reply"}
                </button>
              </div>
            </form>
          </>
        )}
      </main>

      {/* Compose Email Modal */}
      {isComposeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setIsComposeOpen(false)}
        >
          <form
            onSubmit={handleComposeSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                New Email
              </h3>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <input
                type="text"
                required
                value={composeTo}
                onChange={(e) => setComposeTo(e.target.value)}
                placeholder="To (comma-separated emails)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <input
                type="text"
                required
                value={composeSubject}
                onChange={(e) => setComposeSubject(e.target.value)}
                placeholder="Subject"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <textarea
                rows={6}
                required
                value={composeBody}
                onChange={(e) => setComposeBody(e.target.value)}
                placeholder="Write your email message..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <div className="flex items-center justify-between pt-1">
                <VoiceDictationButton
                  onTranscript={(text) =>
                    setComposeBody((prev) => (prev ? `${prev} ${text}` : text))
                  }
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingCompose}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {sendingCompose ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Send Email
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
