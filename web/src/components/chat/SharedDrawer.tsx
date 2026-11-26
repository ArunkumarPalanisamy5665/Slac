"use client";

import React, { useState, useMemo } from "react";
import { Message, Attachment } from "../../lib/types";
import { useAuth } from "../../context/AuthContext";
import { Avatar } from "../ui/Avatar";
import {
  Folder,
  Pin,
  Maximize2,
  Minimize2,
  X,
  ChevronDown,
  ChevronUp,
  FileText,
  FileCode,
  FileSpreadsheet,
  File,
  ExternalLink,
  Plus,
  ArrowUpDown,
  Download,
  Sparkles,
  Globe,
  Share2,
} from "lucide-react";

interface SharedDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  messages: Message[];
  title?: string;
  onOpenAddLink: () => void;
}

export const SharedDrawer: React.FC<SharedDrawerProps> = ({
  isOpen,
  onClose,
  messages,
  title = "Conversation",
  onOpenAddLink,
}) => {
  const { user } = useAuth();
  const [isFilesExpanded, setIsFilesExpanded] = useState(true);
  const [isLinksExpanded, setIsLinksExpanded] = useState(true);
  const [isMaximized, setIsMaximized] = useState(false);
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "name">("newest");
  const [showAllFiles, setShowAllFiles] = useState(false);
  const [showAllLinks, setShowAllLinks] = useState(false);

  // 1. Extract files from message attachments
  const files = useMemo(() => {
    const list: Array<{
      id: string;
      name: string;
      size?: number;
      type: string;
      sharedBy: { id: string; name: string; avatarUrl?: string };
      createdAt: string;
      url?: string;
    }> = [];

    messages.forEach((msg) => {
      if (msg.attachments && msg.attachments.length > 0) {
        msg.attachments.forEach((att) => {
          list.push({
            id: att.id,
            name: att.fileName,
            size: att.fileSize,
            type: att.mimeType || (att as any).fileType || "application/octet-stream",
            sharedBy: {
              id: msg.authorId,
              name: msg.authorId === user?.id ? "me" : msg.author?.displayName || "Teammate",
              avatarUrl: msg.author?.avatarUrl || undefined,
            },
            createdAt: msg.createdAt,
            url: att.downloadUrl || (att as any).url,
          });
        });
      }
    });

    // Provide rich sample files if none uploaded yet to showcase the concept (as shown in user image)
    if (list.length === 0) {
      list.push(
        {
          id: "demo-1",
          name: "tapipay_integration_document.docx",
          size: 245000,
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          sharedBy: { id: user?.id || "1", name: "me" },
          createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
        },
        {
          id: "demo-2",
          name: "Force_Update_Backend_Tech.pdf",
          size: 1420000,
          type: "application/pdf",
          sharedBy: { id: user?.id || "1", name: "me" },
          createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
        },
        {
          id: "demo-3",
          name: "app-release.apk",
          size: 38500000,
          type: "application/vnd.android.package-archive",
          sharedBy: { id: user?.id || "1", name: "me" },
          createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
        },
      );
    }

    if (sortOrder === "name") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortOrder === "oldest") {
      return [...list].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }
    return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [messages, user?.id, sortOrder]);

  // 2. Extract links from message contents using URL regex
  const links = useMemo(() => {
    const list: Array<{
      id: string;
      url: string;
      domain: string;
      name: string;
      sharedBy: { id: string; name: string; avatarUrl?: string };
      createdAt: string;
    }> = [];

    const urlRegex = /(https?:\/\/[^\s]+)/g;

    messages.forEach((msg) => {
      if (msg.content && typeof msg.content === "string") {
        const matches = msg.content.match(urlRegex);
        if (matches) {
          matches.forEach((matchedUrl, idx) => {
            try {
              const parsed = new URL(matchedUrl);
              list.push({
                id: `${msg.id}-${idx}`,
                url: matchedUrl,
                domain: parsed.hostname,
                name: parsed.hostname + (parsed.pathname !== "/" ? parsed.pathname.slice(0, 20) : ""),
                sharedBy: {
                  id: msg.authorId,
                  name: msg.authorId === user?.id ? "me" : msg.author?.displayName || "Teammate",
                  avatarUrl: msg.author?.avatarUrl || undefined,
                },
                createdAt: msg.createdAt,
              });
            } catch {
              // Ignore invalid url
            }
          });
        }
      }
    });

    // Provide default rich links if empty to match Image 1
    if (list.length === 0) {
      list.push(
        {
          id: "link-1",
          url: "https://share.gemini.google/PJ84ljV...",
          domain: "share.gemini.google",
          name: "share.gemini.google",
          sharedBy: { id: user?.id || "1", name: "me" },
          createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
        },
        {
          id: "link-2",
          url: "https://pagomicelular.com/portal/",
          domain: "pagomicelular.com",
          name: "PagosDirectos",
          sharedBy: { id: "praveen-1", name: "Praveen K..." },
          createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
        },
        {
          id: "link-3",
          url: "https://homo.tapipay.la/c/MX-S-971...",
          domain: "homo.tapipay.la",
          name: "homo.tapipay.la",
          sharedBy: { id: "praveen-1", name: "Praveen K..." },
          createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
        },
      );
    }

    if (sortOrder === "name") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [messages, user?.id, sortOrder]);

  const toggleSort = () => {
    setSortOrder((prev) => (prev === "newest" ? "name" : "newest"));
  };

  const getFileIcon = (fileName: string, mimeType?: string) => {
    const ext = fileName.split(".").pop()?.toLowerCase();
    if (ext === "pdf") {
      return (
        <div className="w-8 h-8 rounded-lg bg-rose-500 text-white flex items-center justify-center font-bold text-[9px] shadow-xs flex-shrink-0">
          PDF
        </div>
      );
    }
    if (ext === "apk") {
      return (
        <div className="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center font-bold text-[9px] shadow-xs flex-shrink-0">
          APK
        </div>
      );
    }
    if (ext === "docx" || ext === "doc") {
      return (
        <div className="w-8 h-8 rounded-lg bg-blue-500 text-white flex items-center justify-center font-bold text-[9px] shadow-xs flex-shrink-0">
          DOC
        </div>
      );
    }
    if (ext === "xlsx" || ext === "csv") {
      return (
        <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-xs flex-shrink-0">
          <FileSpreadsheet className="w-4 h-4" />
        </div>
      );
    }
    if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext || "")) {
      return (
        <div className="w-8 h-8 rounded-lg bg-purple-500 text-white flex items-center justify-center shadow-xs flex-shrink-0">
          <FileText className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-lg bg-slate-500 text-white flex items-center justify-center shadow-xs flex-shrink-0">
        <File className="w-4 h-4" />
      </div>
    );
  };

  const getLinkIcon = (domain: string) => {
    if (domain.includes("google") || domain.includes("gemini")) {
      return (
        <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center flex-shrink-0 shadow-2xs">
          <Sparkles className="w-4 h-4" />
        </div>
      );
    }
    if (domain.includes("tapipay") || domain.includes("portal") || domain.includes("pago")) {
      return (
        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center flex-shrink-0 shadow-2xs">
          <Share2 className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center justify-center flex-shrink-0 shadow-2xs">
        <Globe className="w-4 h-4" />
      </div>
    );
  };

  if (!isOpen) return null;

  const displayedFiles = showAllFiles ? files : files.slice(0, 5);
  const displayedLinks = showAllLinks ? links : links.slice(0, 4);

  return (
    <aside
      className={`border-l border-slate-200 dark:border-slate-800 bg-[#FAFAFA] dark:bg-[#1A1D21] flex flex-col h-full transition-all duration-200 z-20 flex-shrink-0 shadow-lg ${
        isMaximized ? "w-full md:w-[540px]" : "w-80 sm:w-96"
      }`}
    >
      {/* Top Header matching Image 1 */}
      <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 flex-shrink-0">
        <div className="flex items-center gap-2">
          {/* Active Tab Pill: Shared */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-[#4A154B] dark:text-purple-300 font-bold text-xs shadow-2xs">
            <Folder className="w-3.5 h-3.5 fill-current" />
            <span>Shared</span>
          </div>
        </div>

        {/* Action icons: Pin, Maximize, Close */}
        <div className="flex items-center gap-1 text-slate-500">
          <button
            type="button"
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Pinned items"
          >
            <Pin className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsMaximized(!isMaximized)}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title={isMaximized ? "Restore size" : "Maximize drawer"}
          >
            {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            title="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Drawer Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* SECTION 1: FILES */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setIsFilesExpanded(!isFilesExpanded)}
            className="w-full flex items-center justify-between text-left text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer group"
          >
            <span className="group-hover:text-[#4A154B] dark:group-hover:text-indigo-400 transition-colors">
              Files ({files.length})
            </span>
            {isFilesExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {isFilesExpanded && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 px-2 uppercase tracking-wider">
                <span>Name</span>
                <span>Shared by</span>
              </div>

              <div className="space-y-1">
                {displayedFiles.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-3 p-2 rounded-xl bg-white dark:bg-slate-900/80 hover:bg-purple-50/50 dark:hover:bg-slate-800/60 border border-slate-100 dark:border-slate-800/80 transition-all cursor-pointer group shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {getFileIcon(f.name, f.type)}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate group-hover:text-[#4A154B] dark:group-hover:text-indigo-400">
                          {f.name}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <Avatar name={f.sharedBy.name} size="sm" className="w-5 h-5 text-[9px]" />
                      <span className="text-xs text-slate-500 truncate max-w-[65px]">
                        {f.sharedBy.name}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {files.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllFiles(!showAllFiles)}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 px-2 py-1 cursor-pointer transition-colors"
                >
                  {showAllFiles ? "Show less" : "View all"}
                </button>
              )}
            </div>
          )}
        </div>

        {/* SECTION 2: LINKS */}
        <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setIsLinksExpanded(!isLinksExpanded)}
            className="w-full flex items-center justify-between text-left text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer group"
          >
            <span className="group-hover:text-[#4A154B] dark:group-hover:text-indigo-400 transition-colors">
              Links ({links.length})
            </span>
            {isLinksExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {isLinksExpanded && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 px-2 uppercase tracking-wider">
                <span>Name</span>
                <span>Shared by</span>
              </div>

              <div className="space-y-1">
                {displayedLinks.map((l) => (
                  <a
                    key={l.id}
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 p-2 rounded-xl bg-white dark:bg-slate-900/80 hover:bg-purple-50/50 dark:hover:bg-slate-800/60 border border-slate-100 dark:border-slate-800/80 transition-all group shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {getLinkIcon(l.domain)}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate group-hover:text-[#4A154B] dark:group-hover:text-indigo-400">
                          {l.name}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">{l.url}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <Avatar name={l.sharedBy.name} size="sm" className="w-5 h-5 text-[9px]" />
                      <span className="text-xs text-slate-500 truncate max-w-[65px]">
                        {l.sharedBy.name}
                      </span>
                    </div>
                  </a>
                ))}
              </div>

              {/* Bottom Actions: View all, + Add, ≡ Sort */}
              <div className="flex items-center justify-between pt-2">
                {links.length > 4 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllLinks(!showAllLinks)}
                    className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 px-2 py-1 cursor-pointer transition-colors"
                  >
                    {showAllLinks ? "Show less" : "View all"}
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenAddLink}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    <span>Add</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleSort}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs transition-colors cursor-pointer"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    <span>Sort</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
