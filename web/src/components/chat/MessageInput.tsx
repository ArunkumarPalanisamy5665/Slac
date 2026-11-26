"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { useSocket } from "../../context/SocketContext";
import { apiClient } from "../../lib/api-client";
import {
  Smile,
  SendHorizontal,
  ChevronDown,
  Paperclip,
  FileText,
  X,
  MapPin,
  Mic,
  Video,
  Plus,
  Film,
  Upload,
  List,
  Quote,
  Link as LinkIcon,
  Code,
} from "lucide-react";
import { EmojiGifPicker } from "./EmojiGifPicker";
import { VoiceRecorder } from "./VoiceRecorder";
import { VideoRecorderModal } from "./VideoRecorderModal";

interface MessageInputProps {
  channelId?: string;
  conversationId?: string;
  placeholder?: string;
  partnerStatus?: string;
  onSendMessage: (content: string, attachmentIds?: string[]) => Promise<void>;
  onOpenShareLocation?: () => void;
}

export const MessageInput: React.FC<MessageInputProps> = ({
  channelId,
  conversationId,
  placeholder = "History is on",
  partnerStatus,
  onSendMessage,
  onOpenShareLocation,
}) => {
  const { typingUsers, sendTyping } = useSocket();

  const [isEmpty, setIsEmpty] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [attachment, setAttachment] = useState<{
    id: string;
    name: string;
    size: number;
  } | null>(null);

  // Formatting toolbar state (Images 1 & 3)
  const [showFormatBar, setShowFormatBar] = useState(false);
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [isStrike, setIsStrike] = useState(false);

  // Popovers state
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showMediaMenu, setShowMediaMenu] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<"emoji" | "gif">("emoji");
  const [isStatusDismissed, setIsStatusDismissed] = useState(false);

  // Voice & Video recording states (Image 2)
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Update formatting state based on cursor/selection
  const updateFormatStates = useCallback(() => {
    try {
      setIsBold(document.queryCommandState("bold"));
      setIsItalic(document.queryCommandState("italic"));
      setIsUnderline(document.queryCommandState("underline"));
      setIsStrike(document.queryCommandState("strikeThrough"));
    } catch (_) {}

    if (editorRef.current) {
      const text = editorRef.current.innerText || "";
      const hasMedia = editorRef.current.querySelector("img, video, audio");
      setIsEmpty(!text.trim() && !hasMedia);
    }
  }, []);

  useEffect(() => {
    const handleSelectionChange = () => {
      if (document.activeElement === editorRef.current) {
        updateFormatStates();
      }
    };
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [updateFormatStates]);

  // Execute standard formatting commands (Image 1: B, I, U, S)
  const execFormat = (cmd: string, val?: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(cmd, false, val);
    updateFormatStates();
  };

  // 1. Bulleted List (Image 3)
  const handleInsertList = () => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand("insertUnorderedList", false);
    updateFormatStates();
  };

  // 2. Blockquote (Image 3)
  const handleInsertQuote = () => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    const selectedText = sel ? sel.toString() : "";
    const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;

    const bq = document.createElement("blockquote");
    bq.className =
      "border-l-3 border-sky-400 pl-3 py-1 my-1.5 italic text-slate-600 dark:text-slate-300 bg-sky-50/50 dark:bg-sky-950/20 rounded-r";
    bq.textContent = selectedText || "Quote";

    if (range && !range.collapsed) {
      range.deleteContents();
      range.insertNode(bq);
    } else if (range) {
      range.insertNode(bq);
    } else if (editorRef.current) {
      editorRef.current.appendChild(bq);
    }
    updateFormatStates();
  };

  // 3. Link (Image 3)
  const handleInsertLink = () => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    const selectedText = sel ? sel.toString() : "";
    const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;

    const url = prompt("Enter URL:", "https://");
    if (!url) return;

    if (selectedText && range && !range.collapsed) {
      document.execCommand("createLink", false, url);
    } else {
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.className =
        "text-sky-600 dark:text-sky-400 underline font-medium hover:text-sky-700";
      a.textContent = url;
      if (range) {
        range.insertNode(a);
      } else if (editorRef.current) {
        editorRef.current.appendChild(a);
      }
    }
    updateFormatStates();
  };

  // 4. Code (Image 3)
  const handleInsertCode = () => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    const selectedText = sel ? sel.toString() : "";
    const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;

    const code = document.createElement("code");
    code.className =
      "px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/60 font-mono text-xs text-purple-700 dark:text-purple-300 font-semibold";
    code.textContent = selectedText || "code";

    if (range && !range.collapsed) {
      range.deleteContents();
      range.insertNode(code);
    } else if (range) {
      range.insertNode(code);
    } else if (editorRef.current) {
      editorRef.current.appendChild(code);
    }
    updateFormatStates();
  };

  const handleInput = () => {
    updateFormatStates();
    sendTyping({ channelId, conversationId });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
      return;
    }
    sendTyping({ channelId, conversationId });
  };

  const activeTypers = typingUsers.filter(
    (t) =>
      (channelId && t.channelId === channelId) ||
      (conversationId && t.conversationId === conversationId),
  );

  const handleFileClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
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

  const handleRemoveAttachment = () => {
    setAttachment(null);
  };

  const handleSelectEmoji = (emoji: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand("insertText", false, emoji);
    updateFormatStates();
  };

  const handleSelectGif = async (gifUrl: string) => {
    setIsPickerOpen(false);
    setIsSending(true);
    try {
      await onSendMessage(gifUrl);
    } catch (err: any) {
      alert("Failed to send GIF: " + err.message);
    } finally {
      setIsSending(false);
    }
  };

  // Send Voice Message (Image 2)
  const handleSendVoiceRecording = async (
    audioBlob: Blob,
    durationSeconds: number,
  ) => {
    setIsVoiceRecording(false);
    setIsSending(true);
    try {
      const fileName = `voice_message_${Date.now()}.webm`;
      const authData = await apiClient.authorizeUpload({
        fileName,
        fileSize: audioBlob.size,
        mimeType: audioBlob.type || "audio/webm",
        channelId,
        conversationId,
      });

      await apiClient.uploadFileToStorage(authData.uploadUrl, audioBlob);
      await apiClient.completeUpload(authData.attachmentId);

      const m = Math.floor(durationSeconds / 60);
      const s = durationSeconds % 60;
      const timeStr = `${m}:${s < 10 ? "0" : ""}${s}`;

      await onSendMessage(`🎙️ Voice message (${timeStr})`, [authData.attachmentId]);
    } catch (err: any) {
      alert("Failed to send voice message: " + err.message);
    } finally {
      setIsSending(false);
    }
  };

  // Send Video Message (Image 2)
  const handleSendVideoRecording = async (
    videoBlob: Blob,
    durationSeconds: number,
  ) => {
    setIsVideoModalOpen(false);
    setIsSending(true);
    try {
      const fileName = `video_message_${Date.now()}.webm`;
      const authData = await apiClient.authorizeUpload({
        fileName,
        fileSize: videoBlob.size,
        mimeType: videoBlob.type || "video/webm",
        channelId,
        conversationId,
      });

      await apiClient.uploadFileToStorage(authData.uploadUrl, videoBlob);
      await apiClient.completeUpload(authData.attachmentId);

      const m = Math.floor(durationSeconds / 60);
      const s = durationSeconds % 60;
      const timeStr = `${m}:${s < 10 ? "0" : ""}${s}`;

      await onSendMessage(`📹 Video message (${timeStr})`, [authData.attachmentId]);
    } catch (err: any) {
      alert("Failed to send video message: " + err.message);
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = async () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML.trim();
    const text = editorRef.current.innerText.trim();

    if ((!text && !attachment) || isSending || isUploading) return;

    setIsSending(true);
    try {
      const attachmentIds = attachment ? [attachment.id] : undefined;
      const hasTags = /<[a-z][\s\S]*>/i.test(html);
      const finalContent = hasTags ? html : text;

      await onSendMessage(
        finalContent || (attachment ? `Shared attachment: ${attachment.name}` : ""),
        attachmentIds,
      );
      editorRef.current.innerHTML = "";
      setIsEmpty(true);
      setAttachment(null);
      setIsBold(false);
      setIsItalic(false);
      setIsUnderline(false);
      setIsStrike(false);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="relative p-2.5 sm:p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex-shrink-0">
      {/* Hidden file input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Video Recorder Modal */}
      <VideoRecorderModal
        isOpen={isVideoModalOpen}
        onClose={() => setIsVideoModalOpen(false)}
        onSendVideo={handleSendVideoRecording}
      />

      {/* Partner Status Banner */}
      {partnerStatus && !isStatusDismissed && (
        <div className="flex items-center justify-between px-3.5 py-1.5 mb-2 rounded-xl bg-slate-100/90 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 animate-in fade-in">
          <div className="flex items-center gap-2 font-medium">
            <span>{partnerStatus}</span>
          </div>
          <button
            type="button"
            onClick={() => setIsStatusDismissed(true)}
            className="p-1 rounded text-slate-400 hover:text-slate-600 transition-colors ml-2 cursor-pointer"
            title="Dismiss status banner"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Typing indicator */}
      <div className="h-4 mb-1 text-[11px] text-slate-500 font-medium flex items-center gap-1.5 pointer-events-none">
        {activeTypers.length > 0 && (
          <span className="flex items-center gap-1 text-slate-500 italic">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-400 animate-ping" />
            {activeTypers.map((t) => t.displayName).join(", ")} is typing...
          </span>
        )}
      </div>

      {/* Emoji & Online GIF Popover */}
      <EmojiGifPicker
        isOpen={isPickerOpen}
        initialTab={pickerTab}
        onClose={() => setIsPickerOpen(false)}
        onSelectEmoji={handleSelectEmoji}
        onSelectGif={handleSelectGif}
      />

      {/* Active Voice Recorder Bar (Image 2) */}
      {isVoiceRecording ? (
        <VoiceRecorder
          onCancel={() => setIsVoiceRecording(false)}
          onSend={handleSendVoiceRecording}
        />
      ) : (
        /* Regular Input Container Row (Images 1, 2, 3) */
        <div
          className={`flex ${
            showFormatBar || attachment ? "items-end" : "items-center"
          } gap-2`}
        >
          {/* Left Circular '+' Button */}
          <div className="relative flex-shrink-0">
            <button
              type="button"
              onClick={() => setShowPlusMenu((prev) => !prev)}
              className="w-10 h-10 rounded-full bg-sky-100 hover:bg-sky-200 text-sky-600 dark:bg-sky-950/60 dark:hover:bg-sky-900 dark:text-sky-300 flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
              title="Actions & attachments"
            >
              <Plus className="w-5 h-5" />
            </button>

            {/* Plus Action Menu */}
            {showPlusMenu && (
              <div className="absolute left-0 bottom-full mb-2 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl py-1.5 z-40 animate-in fade-in zoom-in-95">
                <button
                  type="button"
                  onClick={() => {
                    setShowPlusMenu(false);
                    handleFileClick();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                >
                  <Paperclip className="w-4 h-4 text-slate-500" /> Attach a file
                </button>
              </div>
            )}
          </div>

          {/* Main Capsule Input Pill */}
          <div className="relative flex-1 rounded-3xl bg-[#EEF4FE] dark:bg-slate-800/90 border border-blue-100/90 dark:border-slate-700/60 transition-all shadow-2xs flex flex-col justify-center min-h-[44px]">
            {/* Formatting Toolbar (Images 1 & 3 - Toggled by 'A' button) */}
            {showFormatBar && (
              <div className="px-3 pt-2 pb-1.5 flex items-center gap-1 border-b border-blue-200/50 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs overflow-x-auto no-scrollbar bg-blue-50/50 dark:bg-slate-850/50 rounded-t-3xl">
                {/* 1st Image: B, I, U, S */}
                <button
                  type="button"
                  onClick={() => execFormat("bold")}
                  className={`w-6 h-6 rounded font-bold flex items-center justify-center cursor-pointer transition-colors ${
                    isBold
                      ? "text-sky-600 bg-sky-100 dark:bg-sky-900/60 dark:text-sky-300"
                      : "hover:bg-blue-100 dark:hover:bg-slate-700"
                  }`}
                  title="Bold"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => execFormat("italic")}
                  className={`w-6 h-6 rounded italic font-serif flex items-center justify-center cursor-pointer transition-colors ${
                    isItalic
                      ? "text-sky-600 bg-sky-100 font-bold dark:bg-sky-900/60 dark:text-sky-300"
                      : "hover:bg-blue-100 dark:hover:bg-slate-700"
                  }`}
                  title="Italic"
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => execFormat("underline")}
                  className={`w-6 h-6 rounded underline flex items-center justify-center cursor-pointer transition-colors ${
                    isUnderline
                      ? "text-sky-600 bg-sky-100 font-bold dark:bg-sky-900/60 dark:text-sky-300"
                      : "hover:bg-blue-100 dark:hover:bg-slate-700"
                  }`}
                  title="Underline"
                >
                  U
                </button>
                <button
                  type="button"
                  onClick={() => execFormat("strikeThrough")}
                  className={`w-6 h-6 rounded line-through flex items-center justify-center cursor-pointer transition-colors ${
                    isStrike
                      ? "text-sky-600 bg-sky-100 font-bold dark:bg-sky-900/60 dark:text-sky-300"
                      : "hover:bg-blue-100 dark:hover:bg-slate-700"
                  }`}
                  title="Strikethrough"
                >
                  S
                </button>

                <span className="w-[1px] h-3.5 bg-slate-300 dark:bg-slate-600 mx-1" />

                {/* 3rd Image: List, Quote, Link, Code */}
                <button
                  type="button"
                  onClick={handleInsertList}
                  className="p-1 rounded hover:bg-blue-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  title="Bulleted list"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleInsertQuote}
                  className="p-1 rounded hover:bg-blue-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  title="Quote"
                >
                  <Quote className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleInsertLink}
                  className="p-1 rounded hover:bg-blue-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  title="Link"
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleInsertCode}
                  className="p-1 rounded hover:bg-blue-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer font-mono"
                  title="Code"
                >
                  <Code className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Attached file chip */}
            {attachment && (
              <div className="px-3 pt-2 flex items-center gap-2">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-purple-200 dark:border-purple-800 text-xs text-purple-900 dark:text-purple-200 shadow-2xs">
                  <FileText className="w-3.5 h-3.5 text-[#4A154B] dark:text-purple-400 flex-shrink-0" />
                  <span className="font-semibold truncate max-w-xs">{attachment.name}</span>
                  <button
                    type="button"
                    onClick={handleRemoveAttachment}
                    className="hover:text-rose-500 transition-colors p-0.5 rounded cursor-pointer"
                    title="Remove attachment"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            {isUploading && (
              <div className="px-3 pt-2 text-xs text-purple-700 dark:text-purple-300 flex items-center gap-2">
                <span className="animate-spin">⏳</span> Uploading attachment...
              </div>
            )}

            {/* Rich Contenteditable Editor & Right Toolbar inside the pill */}
            <div className="relative flex items-center gap-2 px-4 py-1">
              <div className="relative flex-1 min-w-0 flex items-center">
                {/* Visual Placeholder */}
                {isEmpty && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 text-sm text-slate-400 dark:text-slate-500 pointer-events-none select-none truncate pr-2">
                    {placeholder}
                  </span>
                )}

                <div
                  ref={editorRef}
                  contentEditable
                  role="textbox"
                  aria-multiline="true"
                  onInput={handleInput}
                  onKeyDown={handleKeyDown}
                  onKeyUp={updateFormatStates}
                  onMouseUp={updateFormatStates}
                  className="w-full text-sm text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none max-h-36 min-h-[26px] py-1.5 leading-relaxed overflow-y-auto"
                />
              </div>

              {/* Right Toolbar inside the pill */}
              <div className="flex items-center gap-0.5 text-slate-500 dark:text-slate-400 flex-shrink-0 pr-0.5">
                {/* 'A' formatting toggle button */}
                <button
                  type="button"
                  onClick={() => setShowFormatBar((prev) => !prev)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs transition-colors cursor-pointer ${
                    showFormatBar
                      ? "bg-sky-200/80 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200"
                      : "hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                  title="Format text"
                >
                  <span className="underline decoration-2">A</span>
                </button>

                {/* Emoji button */}
                <button
                  type="button"
                  onClick={() => {
                    if (isPickerOpen && pickerTab === "emoji") {
                      setIsPickerOpen(false);
                    } else {
                      setPickerTab("emoji");
                      setIsPickerOpen(true);
                    }
                  }}
                  className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  title="Add emoji"
                >
                  <Smile className="w-4 h-4" />
                </button>

                {/* GIF button (Available via Emoji picker on mobile) */}
                <button
                  type="button"
                  onClick={() => {
                    if (isPickerOpen && pickerTab === "gif") {
                      setIsPickerOpen(false);
                    } else {
                      setPickerTab("gif");
                      setIsPickerOpen(true);
                    }
                  }}
                  className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  title="Search GIFs"
                >
                  <Film className="w-4 h-4" />
                </button>

                {/* Attachment button (Available via left '+' button on mobile) */}
                <button
                  type="button"
                  onClick={handleFileClick}
                  className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  title="Upload file"
                >
                  <Upload className="w-4 h-4" />
                </button>

                {/* Voice / Video message record button (Image 2) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowMediaMenu((prev) => !prev)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      showMediaMenu
                        ? "bg-sky-200 text-sky-700"
                        : "hover:bg-black/5 dark:hover:bg-white/5 text-sky-600 dark:text-sky-400"
                    }`}
                    title="Voice or video message"
                  >
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-current flex items-center justify-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    </span>
                  </button>

                  {/* Media Popover (Image 2) */}
                  {showMediaMenu && (
                    <div className="absolute right-0 bottom-full mb-3 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl py-2 z-50 pointer-events-auto animate-in fade-in zoom-in-95">
                      <button
                        type="button"
                        onClick={() => {
                          setShowMediaMenu(false);
                          setIsVoiceRecording(true);
                        }}
                        className="w-full flex items-center gap-3 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                      >
                        <Mic className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                        <span>Voice message</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMediaMenu(false);
                          setIsVideoModalOpen(true);
                        }}
                        className="w-full flex items-center gap-3 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                      >
                        <Video className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                        <span>Video message</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Split Send Button Container */}
          <div className="h-10 flex items-center bg-blue-50/90 dark:bg-slate-800 border border-blue-200/80 dark:border-slate-700 rounded-full overflow-hidden flex-shrink-0 shadow-2xs">
            <button
              type="button"
              className="h-full px-2.5 hover:bg-blue-100/80 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer border-r border-blue-200/60 dark:border-slate-700 flex items-center justify-center"
              title="Send options"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={isEmpty && !attachment}
              className="h-full px-3 text-sky-600 dark:text-sky-400 hover:bg-blue-100/80 dark:hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-transparent transition-colors cursor-pointer flex items-center justify-center"
              title="Send message"
            >
              <SendHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
