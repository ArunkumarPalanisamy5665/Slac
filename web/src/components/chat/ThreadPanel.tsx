"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  X,
  MessageSquare,
  CornerDownRight,
  SendHorizontal,
  Smile,
  Paperclip,
  Loader2,
  FileText,
} from "lucide-react";
import { Message } from "../../lib/types";
import { MessageItem } from "./MessageItem";
import { apiClient } from "../../lib/api-client";
import { useSocket } from "../../context/SocketContext";
import { useAuth } from "../../context/AuthContext";
import { EmojiGifPicker } from "./EmojiGifPicker";

interface ThreadPanelProps {
  parentMessage: Message;
  channelId?: string;
  conversationId?: string;
  onClose: () => void;
  onReplyAdded?: (reply: Message) => void;
}

export const ThreadPanel: React.FC<ThreadPanelProps> = ({
  parentMessage,
  channelId,
  conversationId,
  onClose,
  onReplyAdded,
}) => {
  const { user } = useAuth();
  const [replies, setReplies] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isEmpty, setIsEmpty] = useState(true);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [attachment, setAttachment] = useState<{
    id: string;
    name: string;
    size: number;
  } | null>(null);

  const { onNewMessage } = useSocket();
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const repliesBottomRef = useRef<HTMLDivElement>(null);

  // Load thread replies
  const loadReplies = useCallback(async () => {
    setLoading(true);
    try {
      if (channelId) {
        const data = await apiClient.getChannelMessages(channelId, 100);
        const threadReplies = (data.messages || []).filter(
          (m) => m.replyToId === parentMessage.id,
        );
        setReplies(threadReplies);
      } else if (conversationId) {
        const data = await apiClient.getConversationMessages(conversationId, 100);
        const threadReplies = (data.messages || []).filter(
          (m) => m.replyToId === parentMessage.id,
        );
        setReplies(threadReplies);
      }
    } catch (err) {
      console.error("Failed to load thread replies:", err);
    } finally {
      setLoading(false);
    }
  }, [channelId, conversationId, parentMessage.id]);

  useEffect(() => {
    loadReplies();
  }, [loadReplies]);

  // Scroll to bottom when replies change
  useEffect(() => {
    repliesBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [replies]);

  // Listen for real-time replies
  useEffect(() => {
    const unsubscribe = onNewMessage((msg: Message) => {
      if (msg.replyToId === parentMessage.id) {
        setReplies((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      }
    });

    return () => {
      unsubscribe();
    };
  }, [parentMessage.id, onNewMessage]);

  const handleInput = () => {
    if (editorRef.current) {
      const text = editorRef.current.innerText || "";
      setIsEmpty(!text.trim());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendReply();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      const authData = await apiClient.authorizeUpload({
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || "application/octet-stream",
        channelId,
        conversationId,
      });

      await apiClient.uploadFileToStorage(authData.uploadUrl, file);
      await apiClient.completeUpload(authData.attachmentId);

      setAttachment({
        id: authData.attachmentId,
        name: file.name,
        size: file.size,
      });
    } catch (err: any) {
      alert("Failed to upload attachment: " + (err.message || "Unknown error"));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleSelectEmoji = (emoji: string) => {
    setIsPickerOpen(false);
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand("insertText", false, emoji);
    handleInput();
  };

  const handleSendReply = async () => {
    if (!editorRef.current) return;
    const text = editorRef.current.innerText.trim();
    const html = editorRef.current.innerHTML.trim();

    if ((!text && !attachment) || isSending || isUploading) return;

    setIsSending(true);
    try {
      const hasTags = /<[a-z][\s\S]*>/i.test(html);
      const finalContent = hasTags ? html : text;
      const content = finalContent || (attachment ? `Shared attachment: ${attachment.name}` : "");
      const attachmentIds = attachment ? [attachment.id] : undefined;

      let reply: Message;
      if (channelId) {
        reply = await apiClient.sendChannelMessage(
          channelId,
          content,
          crypto.randomUUID(),
          parentMessage.id,
          attachmentIds,
        );
      } else if (conversationId) {
        reply = await apiClient.sendConversationMessage(
          conversationId,
          content,
          crypto.randomUUID(),
          parentMessage.id,
          attachmentIds,
        );
      } else {
        return;
      }

      setReplies((prev) => {
        if (prev.some((m) => m.id === reply.id)) return prev;
        return [...prev, reply];
      });

      if (onReplyAdded) {
        onReplyAdded(reply);
      }

      // Reset editor
      editorRef.current.innerHTML = "";
      setIsEmpty(true);
      setAttachment(null);
    } catch (err: any) {
      alert("Failed to send thread reply: " + err.message);
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteReply = async (replyId: string) => {
    try {
      await apiClient.deleteMessage(replyId);
      setReplies((prev) => prev.filter((m) => m.id !== replyId));
    } catch (err: any) {
      alert("Failed to delete reply: " + err.message);
    }
  };

  const handleReactionToggle = async (messageId: string, emoji: string) => {
    try {
      const target =
        replies.find((r) => r.id === messageId) ||
        (parentMessage.id === messageId ? parentMessage : null);
      const existing = target?.reactions || [];
      const currentUserId = user?.id || "";
      const alreadyReacted = existing.some(
        (r) => r.emoji === emoji && (r.userId === currentUserId || !r.userId),
      );

      if (alreadyReacted) {
        await apiClient.removeReaction(messageId, emoji);
        setReplies((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  reactions: (m.reactions || []).filter(
                    (r) => !(r.emoji === emoji && (r.userId === currentUserId || !r.userId)),
                  ),
                }
              : m,
          ),
        );
      } else {
        await apiClient.addReaction(messageId, emoji);
        setReplies((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  reactions: [
                    ...(m.reactions || []),
                    {
                      id: crypto.randomUUID(),
                      messageId,
                      userId: currentUserId,
                      emoji,
                      createdAt: new Date().toISOString(),
                    },
                  ],
                }
              : m,
          ),
        );
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <aside className="w-full sm:w-[400px] md:w-[440px] border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col flex-shrink-0 z-20 shadow-2xl transition-all h-full">
      {/* Header */}
      <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#4A154B] dark:text-sky-400" />
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
            Thread
          </h3>
          <span className="text-xs text-slate-400 font-medium">
            {replies.length} {replies.length === 1 ? "reply" : "replies"}
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          title="Close thread"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Parent Root Message */}
      <div className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-950/40 flex-shrink-0">
        <MessageItem
          message={parentMessage}
          isThreadRoot
          onReactionToggle={handleReactionToggle}
        />
      </div>

      {/* Replies Divider */}
      <div className="px-4 py-2 bg-slate-100/70 dark:bg-slate-800/40 flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex-shrink-0">
        <CornerDownRight className="w-3.5 h-3.5" />
        <span>
          {replies.length} {replies.length === 1 ? "reply" : "replies"}
        </span>
      </div>

      {/* Replies Scroll Area */}
      <div className="flex-1 overflow-y-auto py-2 divide-y divide-slate-100 dark:divide-slate-800/40">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            <span>Loading replies...</span>
          </div>
        ) : replies.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No replies yet. Be the first to start the conversation!
          </div>
        ) : (
          replies.map((reply) => (
            <MessageItem
              key={reply.id}
              message={reply}
              isThreadRoot
              onDeleteMessage={handleDeleteReply}
              onReactionToggle={handleReactionToggle}
            />
          ))
        )}
        <div ref={repliesBottomRef} />
      </div>

      {/* Dedicated Thread Composer - Slack Style Clean Box */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pb-6 sm:pb-4 flex-shrink-0 relative">
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Floating Emoji Picker Popover */}
        {isPickerOpen && (
          <div className="absolute right-3 bottom-full mb-2 z-50 animate-in fade-in zoom-in-95">
            <EmojiGifPicker
              isOpen={isPickerOpen}
              onClose={() => setIsPickerOpen(false)}
              onSelectEmoji={handleSelectEmoji}
              onSelectGif={(url) => {
                setIsPickerOpen(false);
                if (editorRef.current) {
                  editorRef.current.innerHTML = url;
                  handleSendReply();
                }
              }}
            />
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 focus-within:bg-white dark:focus-within:bg-slate-900 focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 transition-all shadow-xs overflow-hidden">
          {/* Text Input Row */}
          <div className="px-3.5 pt-2.5 pb-1 min-h-[52px] relative">
            {isEmpty && (
              <span className="absolute left-3.5 top-2.5 text-xs text-slate-400 dark:text-slate-500 pointer-events-none select-none">
                Reply in thread...
              </span>
            )}
            <div
              ref={editorRef}
              contentEditable
              role="textbox"
              aria-multiline="true"
              onInput={handleInput}
              onKeyDown={handleKeyDown}
              className="w-full text-xs text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none min-h-[38px] max-h-28 overflow-y-auto leading-relaxed"
            />
          </div>

          {/* Attached file chip */}
          {attachment && (
            <div className="px-3 pb-2 flex items-center gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 shadow-2xs">
                <FileText className="w-3.5 h-3.5 text-sky-500 flex-shrink-0" />
                <span className="font-medium truncate max-w-[200px]">
                  {attachment.name}
                </span>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="hover:text-rose-500 p-0.5 rounded cursor-pointer transition-colors"
                  title="Remove attachment"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {isUploading && (
            <div className="px-3 pb-2 text-[11px] text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading attachment...
            </div>
          )}

          {/* Bottom Toolbar Row - Clean and Uncluttered */}
          <div className="px-2.5 py-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between bg-slate-100/40 dark:bg-slate-900/40">
            {/* Left formatting & attachment tools */}
            <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setIsPickerOpen((prev) => !prev)}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                title="Add emoji"
              >
                <Smile className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                title="Attach file"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  document.execCommand("bold");
                  editorRef.current?.focus();
                }}
                className="w-6 h-6 rounded flex items-center justify-center font-bold text-xs hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                title="Bold"
              >
                B
              </button>

              <button
                type="button"
                onClick={() => {
                  document.execCommand("italic");
                  editorRef.current?.focus();
                }}
                className="w-6 h-6 rounded flex items-center justify-center italic font-serif text-xs hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                title="Italic"
              >
                I
              </button>
            </div>

            {/* Right Send Button */}
            <button
              type="button"
              onClick={handleSendReply}
              disabled={(isEmpty && !attachment) || isSending || isUploading}
              className="flex items-center justify-center w-7 h-7 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-30 disabled:hover:bg-sky-600 text-white transition-all shadow-xs cursor-pointer flex-shrink-0"
              title="Send reply (Enter)"
            >
              {isSending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <SendHorizontal className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
