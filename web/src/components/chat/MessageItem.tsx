"use client";

import React, { useState, useMemo } from "react";
import { Message, Attachment } from "../../lib/types";
import { Avatar } from "../ui/Avatar";
import { formatTime } from "../../lib/utils";
import { useAuth } from "../../context/AuthContext";
import { apiClient } from "../../lib/api-client";
import { AttachmentCard } from "./AttachmentCard";
import { RichTextRenderer } from "./RichTextRenderer";
import { ImageLightboxModal } from "../modals/ImageLightboxModal";
import { GoogleMeetCard } from "./GoogleMeetCard";
import { CallEventCard } from "./CallEventCard";
import {
  MapPin,
  Trash2,
  Edit2,
  MessageSquare,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  User,
} from "lucide-react";

interface MessageItemProps {
  message: Message;
  readers?: Array<{ id: string; displayName: string; avatarUrl?: string | null }>;
  onDeleteMessage?: (messageId: string) => void;
  onReactionToggle?: (messageId: string, emoji: string) => void;
  onOpenThread?: (message: Message) => void;
  onEditMessage?: (messageId: string, newContent: string) => void;
  onStartCall?: (isVideo?: boolean) => void;
  isThreadRoot?: boolean;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  readers,
  onDeleteMessage,
  onReactionToggle,
  onOpenThread,
  onEditMessage,
  onStartCall,
  isThreadRoot = false,
}) => {
  const { user } = useAuth();
  const isAuthor = user?.id === message.authorId;

  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const isLongMessage = useMemo(() => {
    if (typeof message.content !== "string") return false;
    const explicitLines = (message.content.match(/\n/g) || []).length + 1;
    const estimatedLines = Math.ceil(message.content.length / 80);
    const totalLines = Math.max(explicitLines, estimatedLines);
    return totalLines > 20 || message.content.length > 1500;
  }, [message.content]);

  // Lightbox state for image preview & download
  const [activeLightboxImage, setActiveLightboxImage] = useState<{
    attachment: Attachment;
    url: string;
  } | null>(null);

  // Group reactions by emoji to avoid duplicates and show count + active user state
  const groupedReactions = useMemo(() => {
    if (!message.reactions || message.reactions.length === 0) return [];
    const map = new Map<
      string,
      { emoji: string; count: number; users: string[]; hasReacted: boolean }
    >();

    for (const r of message.reactions) {
      if (!map.has(r.emoji)) {
        map.set(r.emoji, {
          emoji: r.emoji,
          count: 0,
          users: [],
          hasReacted: false,
        });
      }
      const group = map.get(r.emoji)!;
      group.count += 1;
      if (r.userId) group.users.push(r.userId);
      if (user?.id && (r.userId === user.id || (!r.userId && isAuthor))) {
        group.hasReacted = true;
      }
    }
    return Array.from(map.values());
  }, [message.reactions, user?.id, isAuthor]);

  const userHasThumbsUp = groupedReactions.some((g) => g.emoji === "👍" && g.hasReacted);
  const userHasHeart = groupedReactions.some((g) => g.emoji === "❤️" && g.hasReacted);

  const handleAddQuickReaction = (emoji: string) => {
    if (onReactionToggle) {
      onReactionToggle(message.id, emoji);
    } else {
      const hasReacted = message.reactions?.some(
        (r) => r.emoji === emoji && (r.userId === user?.id || (!r.userId && isAuthor))
      );
      if (hasReacted) {
        apiClient.removeReaction(message.id, emoji).catch(console.error);
      } else {
        apiClient.addReaction(message.id, emoji).catch(console.error);
      }
    }
  };

  const handleSaveEdit = async () => {
    if (!editContent.trim() || isSavingEdit) return;
    setIsSavingEdit(true);
    try {
      if (onEditMessage) {
        await onEditMessage(message.id, editContent.trim());
      } else {
        await apiClient.editMessage(message.id, editContent.trim());
      }
      setIsEditing(false);
    } catch (err: any) {
      alert("Failed to edit message: " + err.message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDownloadAttachment = async (attachment: Attachment) => {
    try {
      const data = await apiClient.getAttachmentDownloadUrl(attachment.id, false);
      if (data?.downloadUrl) {
        // Create an anchor and trigger immediate browser download
        const a = document.createElement("a");
        a.href = data.downloadUrl;
        a.download = attachment.fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } catch (err: any) {
      alert("Failed to download attachment: " + err.message);
    }
  };

  const replyCount = message._count?.replies || 0;

  // Determine if the message text is only the auto-generated caption
  const hasAttachments = Boolean(message.attachments && message.attachments.length > 0);
  const isAutoCaption =
    hasAttachments &&
    typeof message.content === "string" &&
    (message.content.startsWith("Shared attachment:") ||
      message.content === "Shared an attachment" ||
      message.content.startsWith("🎙️ Voice message") ||
      message.content.startsWith("📹 Video message") ||
      message.attachments?.some((a) => message.content === a.fileName));

  const isGifUrl =
    typeof message.content === "string" &&
    /^https?:\/\/[^\s]+(\.(gif|webp)|giphy\.com|tenor\.com)[^\s]*$/i.test(message.content.trim());

  const isMeetCard =
    typeof message.content === "string" &&
    (message.content.includes("meet.google.com") ||
      message.content.includes("Join Video Meeting") ||
      message.content.includes("Join video meeting") ||
      message.content.includes("meet.jit.si"));

  const isCallCard =
    typeof message.content === "string" &&
    (message.type === "SYSTEM" ||
      message.content.includes("call ended") ||
      message.content.includes("Missed") ||
      message.content.includes("📞") ||
      message.content.includes("📹") ||
      message.content.includes("📵")) &&
    (message.content.includes("Audio call") ||
      message.content.includes("video call") ||
      message.content.includes("Video call") ||
      message.content.includes("audio call") ||
      message.content.includes("📞") ||
      message.content.includes("📹") ||
      message.content.includes("📵"));

  const meetUrl = isMeetCard
    ? message.content.match(/https?:\/\/[^\s]+/)?.[0] || "https://meet.google.com/new"
    : "";

  // 1. SENDER SIDE (CURRENT USER) - RIGHT ALIGNED BUBBLE (MATCHING IMAGE 4)
  if (isAuthor) {
    return (
      <>
        <div id={`message-${message.id}`} className="group relative flex flex-col items-end px-4 sm:px-6 py-1.5 transition-colors rounded-xl">
          {/* Timestamp Header above Bubble */}
          <div className="flex items-center gap-1.5 mb-1 mr-1 text-[11px] text-slate-400 font-medium">
            <span>{formatTime(message.createdAt)}</span>
            {message.isEdited && (
              <span className="text-[10px] text-slate-400 font-normal italic">
                (edited)
              </span>
            )}
          </div>

          <div className="relative flex items-end justify-end gap-1.5 max-w-full min-w-0">
            {/* Read Receipt Avatar(s) - Positioned at bottom-left of the sender bubble */}
            {readers && readers.length > 0 && (
              <div
                className="flex items-center -space-x-1 mb-0.5 flex-shrink-0 animate-in fade-in zoom-in-75 duration-200 select-none"
                title={`Read by ${readers.map((r) => r.displayName).join(", ")}`}
              >
                {readers.map((reader) => (
                  <div key={reader.id} className="relative group/reader" title={reader.displayName}>
                    {reader.avatarUrl ? (
                      <img
                        src={reader.avatarUrl}
                        alt={reader.displayName}
                        className="w-4 h-4 rounded-full object-cover ring-1.5 ring-white dark:ring-slate-900 shadow-2xs"
                      />
                    ) : (
                      <div
                        className="w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 ring-1.5 ring-white dark:ring-slate-900 shadow-2xs flex items-center justify-center text-[9px] font-bold"
                        title={reader.displayName}
                      >
                        {reader.displayName
                          ? reader.displayName.trim().charAt(0).toUpperCase()
                          : <User className="w-2.5 h-2.5" />}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Bubble & Attachments Container */}
            <div className={`relative flex flex-col items-end gap-1.5 min-w-0 ${isCallCard ? "w-full sm:w-auto max-w-full" : "max-w-[85%] sm:max-w-[75%]"}`}>
              {/* Hover Action Bar on the left of sender bubble - absolute positioned so it never shifts layout or causes zoom */}
              <div className="hidden group-hover:flex absolute right-full mr-2 bottom-1 items-center gap-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-md px-1 py-0.5 z-20 whitespace-nowrap">
                <button
                  onClick={() => handleAddQuickReaction("👍")}
                  className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                    userHasThumbsUp
                      ? "bg-blue-100 dark:bg-blue-900/60 ring-1 ring-blue-400"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                  title={userHasThumbsUp ? "Remove 👍 reaction" : "React with 👍"}
                >
                  👍
                </button>
                <button
                  onClick={() => handleAddQuickReaction("❤️")}
                  className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                    userHasHeart
                      ? "bg-rose-100 dark:bg-rose-900/60 ring-1 ring-rose-400"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                  title={userHasHeart ? "Remove ❤️ reaction" : "React with ❤️"}
                >
                  ❤️
                </button>
                {!isThreadRoot && onOpenThread && (
                  <button
                    onClick={() => onOpenThread(message)}
                    className="p-1 text-slate-500 hover:text-[#4A154B] dark:hover:text-purple-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                    title="Reply in thread"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </button>
                )}
                {!isEditing && (
                  <button
                    onClick={() => setIsEditing(true)}
                    className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                    title="Edit message"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                )}
                {onDeleteMessage && (
                  <button
                    onClick={() => onDeleteMessage(message.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded transition-colors cursor-pointer"
                    title="Delete message"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Message text or edit form */}
              {isEditing ? (
                <div className="w-full min-w-[240px] space-y-2 bg-white dark:bg-slate-950 p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 shadow-sm">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full p-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#4A154B]"
                    rows={2}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => {
                        setEditContent(message.content);
                        setIsEditing(false);
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                    >
                      <X className="w-3 h-3 inline mr-1" /> Cancel
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      disabled={isSavingEdit || !editContent.trim()}
                      className="px-2.5 py-1 text-xs font-semibold rounded-md bg-[#4A154B] text-white hover:bg-[#611F69] disabled:opacity-50 transition-colors"
                    >
                      <Check className="w-3 h-3 inline mr-1" /> Save
                    </button>
                  </div>
                </div>
              ) : (
                !isAutoCaption &&
                message.content && (
                  isCallCard ? (
                    <CallEventCard
                      content={message.content}
                      createdAt={message.createdAt}
                      onCallBack={onStartCall}
                    />
                  ) : isMeetCard ? (
                    <GoogleMeetCard url={meetUrl} isSender={true} />
                  ) : isGifUrl ? (
                    <div
                      onClick={() =>
                        setActiveLightboxImage({
                          attachment: { id: message.id, fileName: "Online GIF", fileSize: 0 } as any,
                          url: message.content.trim(),
                        })
                      }
                      className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80 max-w-xs sm:max-w-sm cursor-pointer shadow-xs hover:shadow-md transition-shadow group/gif relative bg-slate-900"
                    >
                      <img
                        src={message.content.trim()}
                        alt="Animated GIF"
                        className="w-full max-h-72 object-cover"
                        loading="lazy"
                      />
                      <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/60 text-[10px] font-bold text-white tracking-wider uppercase">
                        GIF
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl rounded-tr-xs bg-[#E8F1FC] dark:bg-blue-950/60 border border-blue-200/60 dark:border-blue-900/40 text-slate-900 dark:text-slate-100 px-4 py-2.5 text-sm shadow-2xs leading-relaxed min-w-0 max-w-full break-words [overflow-wrap:anywhere] [word-break:break-word] overflow-hidden">
                      <div className={isLongMessage && !isExpanded ? "max-h-[460px] line-clamp-[20] [-webkit-line-clamp:20] [display:-webkit-box] [-webkit-box-orient:vertical] overflow-hidden relative" : "relative"}>
                        <RichTextRenderer content={message.content} />
                        {isLongMessage && !isExpanded && (
                          <div className="absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-[#E8F1FC] dark:from-[#0d1f38] to-transparent pointer-events-none" />
                        )}
                      </div>
                      {isLongMessage && (
                        <button
                          type="button"
                          onClick={() => setIsExpanded(!isExpanded)}
                          className="mt-1.5 text-xs font-bold text-[#0084ff] dark:text-sky-400 hover:text-blue-700 dark:hover:text-sky-300 flex items-center gap-1 cursor-pointer transition-colors select-none"
                        >
                          <span>{isExpanded ? "Show less" : "Read more"}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  )
                )
              )}

              {/* Attachments Card (Image preview or file card) */}
              {hasAttachments && (
                <div className="space-y-1.5 w-full flex flex-col items-end">
                  {message.attachments!.map((att) => (
                    <AttachmentCard
                      key={att.id}
                      attachment={att}
                      isSender={true}
                      onOpenImage={(a, url) => setActiveLightboxImage({ attachment: a, url })}
                      onDownload={handleDownloadAttachment}
                    />
                  ))}
                </div>
              )}

              {/* Location Share Bubble (Hidden for now) */}
            </div>
          </div>

          {/* Reactions List */}
          {groupedReactions.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1 mr-1 justify-end">
              {groupedReactions.map((g) => (
                <button
                  key={g.emoji}
                  onClick={() => handleAddQuickReaction(g.emoji)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                    g.hasReacted
                      ? "bg-blue-50 dark:bg-blue-950/70 border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300 ring-1 ring-blue-400/40"
                      : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400"
                  }`}
                  title={`${g.emoji} (${g.count}) - Click to ${g.hasReacted ? "remove" : "add"}`}
                >
                  <span>{g.emoji}</span>
                  {g.count > 1 && <span className="text-[11px] font-bold">{g.count}</span>}
                </button>
              ))}
            </div>
          )}

          {/* Thread Replies */}
          {!isThreadRoot && replyCount > 0 && onOpenThread && (
            <button
              onClick={() => onOpenThread(message)}
              className="mt-1 mr-1 inline-flex items-center gap-1 text-xs font-semibold text-[#1164A3] dark:text-sky-400 hover:underline cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{replyCount} {replyCount === 1 ? "reply" : "replies"}</span>
            </button>
          )}
        </div>

        {/* Lightbox Modal */}
        <ImageLightboxModal
          isOpen={Boolean(activeLightboxImage)}
          onClose={() => setActiveLightboxImage(null)}
          attachment={activeLightboxImage?.attachment || null}
          imageUrl={activeLightboxImage?.url || null}
          onDownload={handleDownloadAttachment}
        />
      </>
    );
  }

  // 2. RECEIVER SIDE (OTHER USERS) - LEFT ALIGNED WITH AVATAR (MATCHING IMAGE 4)
  return (
    <>
      <div id={`message-${message.id}`} className="group relative flex items-start gap-3 px-4 sm:px-6 py-1.5 transition-colors rounded-xl">
        {/* Avatar */}
        <Avatar
          name={message.author?.displayName || "Unknown User"}
          src={message.author?.avatarUrl}
          size="md"
          className="mt-0.5 flex-shrink-0"
        />

        {/* Content Body */}
        <div className="flex-1 min-w-0">
          {/* Sender Name & Timestamp Header */}
          <div className="flex items-baseline gap-2 mb-1">
            <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
              {message.author?.displayName || "Team Member"}
            </span>
            <span className="text-[11px] text-slate-400 font-medium">
              {formatTime(message.createdAt)}
            </span>
            {message.isEdited && (
              <span className="text-[10px] text-slate-400 font-normal italic">
                (edited)
              </span>
            )}
          </div>

          <div className="relative flex items-start max-w-full min-w-0">
            <div className={`relative flex flex-col items-start gap-1.5 min-w-0 ${isCallCard ? "w-full sm:w-auto max-w-full" : "max-w-[85%] sm:max-w-[75%]"}`}>
              {/* Hover Action Bar on the right of receiver bubble - absolute positioned so it never shifts layout */}
              <div className="hidden group-hover:flex absolute left-full ml-2 bottom-1 items-center gap-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-md px-1 py-0.5 z-20 whitespace-nowrap">
                <button
                  onClick={() => handleAddQuickReaction("👍")}
                  className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                    userHasThumbsUp
                      ? "bg-blue-100 dark:bg-blue-900/60 ring-1 ring-blue-400"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                  title={userHasThumbsUp ? "Remove 👍 reaction" : "React with 👍"}
                >
                  👍
                </button>
                <button
                  onClick={() => handleAddQuickReaction("❤️")}
                  className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                    userHasHeart
                      ? "bg-rose-100 dark:bg-rose-900/60 ring-1 ring-rose-400"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                  title={userHasHeart ? "Remove ❤️ reaction" : "React with ❤️"}
                >
                  ❤️
                </button>
                {!isThreadRoot && onOpenThread && (
                  <button
                    onClick={() => onOpenThread(message)}
                    className="p-1 text-slate-500 hover:text-[#4A154B] dark:hover:text-purple-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                    title="Reply in thread"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Message text or Animated GIF */}
              {!isAutoCaption && message.content && (
                isCallCard ? (
                  <CallEventCard
                    content={message.content}
                    createdAt={message.createdAt}
                    onCallBack={onStartCall}
                  />
                ) : isMeetCard ? (
                  <GoogleMeetCard url={meetUrl} isSender={false} />
                ) : isGifUrl ? (
                  <div
                    onClick={() =>
                      setActiveLightboxImage({
                        attachment: { id: message.id, fileName: "Online GIF", fileSize: 0 } as any,
                        url: message.content.trim(),
                      })
                    }
                    className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80 max-w-xs sm:max-w-sm cursor-pointer shadow-xs hover:shadow-md transition-shadow group/gif relative bg-slate-900"
                  >
                    <img
                      src={message.content.trim()}
                      alt="Animated GIF"
                      className="w-full max-h-72 object-cover"
                      loading="lazy"
                    />
                    <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/60 text-[10px] font-bold text-white tracking-wider uppercase">
                      GIF
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl rounded-tl-xs bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/50 text-slate-900 dark:text-slate-100 px-4 py-2.5 text-sm shadow-2xs leading-relaxed min-w-0 max-w-full break-words [overflow-wrap:anywhere] [word-break:break-word] overflow-hidden">
                    <div className={isLongMessage && !isExpanded ? "max-h-[460px] line-clamp-[20] [-webkit-line-clamp:20] [display:-webkit-box] [-webkit-box-orient:vertical] overflow-hidden relative" : "relative"}>
                      <RichTextRenderer content={message.content} />
                      {isLongMessage && !isExpanded && (
                        <div className="absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-slate-100 dark:from-slate-800 to-transparent pointer-events-none" />
                      )}
                    </div>
                    {isLongMessage && (
                      <button
                        type="button"
                        onClick={() => setIsExpanded(!isExpanded)}
                        className="mt-1.5 text-xs font-bold text-[#0084ff] dark:text-sky-400 hover:text-blue-700 dark:hover:text-sky-300 flex items-center gap-1 cursor-pointer transition-colors select-none"
                      >
                        <span>{isExpanded ? "Show less" : "Read more"}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                )
              )}

              {/* Attachments Card (Image preview or file card) */}
              {hasAttachments && (
                <div className="space-y-1.5 w-full flex flex-col items-start">
                  {message.attachments!.map((att) => (
                    <AttachmentCard
                      key={att.id}
                      attachment={att}
                      isSender={false}
                      onOpenImage={(a, url) => setActiveLightboxImage({ attachment: a, url })}
                      onDownload={handleDownloadAttachment}
                    />
                  ))}
                </div>
              )}

              {/* Location Share Bubble (Hidden for now) */}
            </div>
          </div>

          {/* Reactions List */}
          {groupedReactions.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1 justify-start">
              {groupedReactions.map((g) => (
                <button
                  key={g.emoji}
                  onClick={() => handleAddQuickReaction(g.emoji)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                    g.hasReacted
                      ? "bg-blue-50 dark:bg-blue-950/70 border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300 ring-1 ring-blue-400/40"
                      : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400"
                  }`}
                  title={`${g.emoji} (${g.count}) - Click to ${g.hasReacted ? "remove" : "add"}`}
                >
                  <span>{g.emoji}</span>
                  {g.count > 1 && <span className="text-[11px] font-bold">{g.count}</span>}
                </button>
              ))}
            </div>
          )}

          {/* Thread Replies */}
          {!isThreadRoot && replyCount > 0 && onOpenThread && (
            <button
              onClick={() => onOpenThread(message)}
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#1164A3] dark:text-sky-400 hover:underline cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{replyCount} {replyCount === 1 ? "reply" : "replies"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Lightbox Modal */}
      <ImageLightboxModal
        isOpen={Boolean(activeLightboxImage)}
        onClose={() => setActiveLightboxImage(null)}
        attachment={activeLightboxImage?.attachment || null}
        imageUrl={activeLightboxImage?.url || null}
        onDownload={handleDownloadAttachment}
      />
    </>
  );
};
