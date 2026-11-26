"use client";

import React, { useState, useEffect, useRef } from "react";
import { Attachment } from "../../lib/types";
import { apiClient } from "../../lib/api-client";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  Image as ImageIcon,
  Play,
  Pause,
  Mic,
  Video,
} from "lucide-react";

interface AttachmentCardProps {
  attachment: Attachment;
  onOpenImage?: (att: Attachment, url: string) => void;
  onDownload?: (att: Attachment) => void;
  isSender?: boolean;
}

export const AttachmentCard: React.FC<AttachmentCardProps> = ({
  attachment,
  onOpenImage,
  onDownload,
  isSender = false,
}) => {
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [videoError, setVideoError] = useState(false);

  // Audio player state
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Check if this attachment was downloaded previously by the receiver
  const [isDownloaded, setIsDownloaded] = useState<boolean>(() => {
    if (isSender) return true;
    if (typeof window !== "undefined") {
      try {
        return localStorage.getItem(`slac_downloaded_${attachment.id}`) === "true";
      } catch {
        return false;
      }
    }
    return false;
  });

  const isVideo =
    attachment.mimeType?.startsWith("video/") ||
    attachment.fileName.startsWith("video_message") ||
    /\.(mp4|mov|mkv|avi)$/i.test(attachment.fileName) ||
    (/\.webm$/i.test(attachment.fileName) &&
      (attachment.mimeType?.startsWith("video/") ||
        attachment.fileName.startsWith("video_message")));

  const isAudio =
    !isVideo &&
    (attachment.mimeType?.startsWith("audio/") ||
      attachment.fileName.startsWith("voice_message") ||
      /\.(mp3|wav|ogg|m4a|aac)$/i.test(attachment.fileName) ||
      (/\.webm$/i.test(attachment.fileName) &&
        (attachment.mimeType?.startsWith("audio/") ||
          attachment.fileName.startsWith("voice_message"))));

  const isImage =
    !isVideo &&
    !isAudio &&
    (attachment.mimeType?.startsWith("image/") ||
      /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(attachment.fileName));

  // Load inline media preview URL for images, audio, and video
  useEffect(() => {
    let active = true;
    const shouldLoadMedia =
      (isSender || isDownloaded) && (isImage || isAudio || isVideo);

    if (shouldLoadMedia) {
      setLoading(true);
      apiClient
        .getAttachmentDownloadUrl(attachment.id, true)
        .then((data) => {
          if (active && data?.downloadUrl) {
            setMediaUrl(data.downloadUrl);
          }
        })
        .catch((err) => {
          console.error("Failed to load attachment media URL:", err);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [attachment.id, isImage, isAudio, isVideo, isSender, isDownloaded]);

  const formatFileSize = (bytes: number) => {
    if (!bytes) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  const formatSeconds = (sec: number) => {
    if (!sec || isNaN(sec)) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const executeDownload = async () => {
    try {
      const data = await apiClient.getAttachmentDownloadUrl(attachment.id, false);
      if (data?.downloadUrl) {
        const link = document.createElement("a");
        link.href = data.downloadUrl;
        link.download = attachment.fileName;
        link.target = "_blank";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
      return data?.downloadUrl;
    } catch (err: any) {
      console.error("Download error:", err);
      throw err;
    }
  };

  const handleReceiverDownloadAndReveal = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloading) return;
    setIsDownloading(true);

    try {
      await executeDownload();
      setIsDownloaded(true);
      try {
        localStorage.setItem(`slac_downloaded_${attachment.id}`, "true");
      } catch {}
    } catch (err: any) {
      alert("Download failed: " + err.message);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDownloadOnly = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onDownload) {
      onDownload(attachment);
    } else {
      try {
        await executeDownload();
      } catch (err: any) {
        alert("Download failed: " + err.message);
      }
    }
  };

  // Toggle Audio Playback
  const toggleAudioPlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!audioRef.current) return;
    if (isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      audioRef.current.play().catch(() => {});
      setIsPlayingAudio(true);
    }
  };

  // Waveform Bar heights simulation (Telegram / Slack style)
  const WAVEFORM_BARS = [35, 65, 45, 80, 50, 95, 70, 40, 85, 60, 100, 75, 45, 90, 55, 70, 40, 85, 60, 75, 50, 90, 65, 40, 75, 55, 35, 60];

  // 1. VOICE / AUDIO MESSAGE PLAYER
  if (isAudio) {
    // If receiver has not yet downloaded the voice message
    if (!isSender && !isDownloaded) {
      return (
        <div
          onClick={handleReceiverDownloadAndReveal}
          className="flex items-center gap-3 p-3 rounded-2xl bg-[#f0f9ff] dark:bg-slate-850 border border-[#bae6fd] dark:border-slate-700 max-w-sm sm:max-w-md w-full shadow-xs hover:shadow-md transition-all cursor-pointer group/audio"
        >
          <button
            type="button"
            onClick={handleReceiverDownloadAndReveal}
            disabled={isDownloading}
            className="w-10 h-10 rounded-full bg-[#0084ff] hover:bg-[#0073e6] active:scale-95 text-white flex items-center justify-center transition-all shadow-md shadow-[#0084ff]/25 flex-shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isDownloading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Download className="w-5 h-5" />
            )}
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100 mb-0.5">
              <span className="flex items-center gap-1.5 truncate">
                <Mic className="w-3.5 h-3.5 text-[#0084ff] flex-shrink-0" />
                <span>Voice message</span>
              </span>
              <span className="text-[11px] font-mono text-slate-500 flex-shrink-0 ml-2">
                {formatFileSize(attachment.fileSize)}
              </span>
            </div>

            <p className="text-[11px] text-[#0084ff] dark:text-[#38bdf8] font-medium flex items-center gap-1">
              <Download className="w-3 h-3" /> Tap to download & listen
            </p>
          </div>
        </div>
      );
    }

    // Modern Waveform Voice Player (Sender or Downloaded Receiver)
    const currentProgressPercent = audioDuration > 0 ? audioProgress / audioDuration : 0;

    return (
      <div className="flex items-center gap-3.5 px-4 py-3 rounded-2xl bg-gradient-to-r from-sky-50 via-blue-50/70 to-sky-50/40 dark:from-slate-850 dark:to-slate-900 border border-sky-200/90 dark:border-slate-700/80 min-w-[280px] sm:min-w-[320px] max-w-sm sm:max-w-md w-full shadow-xs">
        {mediaUrl && (
          <audio
            ref={audioRef}
            src={mediaUrl}
            onTimeUpdate={() => {
              if (audioRef.current) {
                setAudioProgress(audioRef.current.currentTime);
                setAudioDuration(audioRef.current.duration || 0);
              }
            }}
            onEnded={() => {
              setIsPlayingAudio(false);
              setAudioProgress(0);
            }}
            onLoadedMetadata={() => {
              if (audioRef.current) {
                setAudioDuration(audioRef.current.duration || 0);
              }
            }}
            className="hidden"
          />
        )}

        {/* Play / Pause button */}
        <button
          type="button"
          onClick={toggleAudioPlay}
          disabled={loading || !mediaUrl}
          className="w-11 h-11 rounded-full bg-[#0084ff] hover:bg-[#0073e6] active:scale-95 text-white flex items-center justify-center transition-all shadow-md shadow-[#0084ff]/25 flex-shrink-0 cursor-pointer disabled:opacity-50"
          title={isPlayingAudio ? "Pause voice note" : "Play voice note"}
        >
          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : isPlayingAudio ? (
            <Pause className="w-5 h-5 fill-current" />
          ) : (
            <Play className="w-5 h-5 ml-0.5 fill-current" />
          )}
        </button>

        {/* Audio Waveform & Labels */}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-100 mb-1.5">
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <Mic className="w-3.5 h-3.5 text-[#0084ff] flex-shrink-0" />
              <span>Voice Note</span>
            </span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 font-semibold flex-shrink-0 ml-2 tabular-nums">
              {formatSeconds(audioProgress || audioDuration)}
            </span>
          </div>

          {/* Interactive Waveform visualization in exact sky blue */}
          <div
            onClick={(e) => {
              if (!audioRef.current || !audioDuration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              audioRef.current.currentTime = pos * audioDuration;
              setAudioProgress(pos * audioDuration);
            }}
            className="h-6 flex items-center gap-[2.5px] cursor-pointer group/wave w-full py-1"
            title="Click to seek"
          >
            {WAVEFORM_BARS.map((heightPercent, idx) => {
              const barPos = idx / WAVEFORM_BARS.length;
              const isPast = barPos <= currentProgressPercent;
              return (
                <div
                  key={idx}
                  className={`flex-1 rounded-full transition-colors duration-100 ${
                    isPast
                      ? "bg-[#0084ff] dark:bg-[#38bdf8]"
                      : "bg-[#bae6fd] dark:bg-slate-700 group-hover/wave:bg-[#7dd3fc]"
                  }`}
                  style={{ height: `${Math.max(4, (heightPercent / 100) * 20)}px` }}
                />
              );
            })}
          </div>
        </div>

        {/* Dedicated Download Button on the far right */}
        <button
          type="button"
          onClick={handleDownloadOnly}
          className="p-2 text-slate-400 hover:text-[#0084ff] hover:bg-sky-100/60 dark:hover:bg-white/5 rounded-xl transition-colors cursor-pointer flex-shrink-0 ml-0.5"
          title="Download audio"
        >
          <Download className="w-4 h-4" />
        </button>
      </div>
    );
  }

  // 2. VIDEO MESSAGE PLAYER
  if (isVideo) {
    // If receiver has not yet downloaded the video message
    if (!isSender && !isDownloaded) {
      return (
        <div
          onClick={handleReceiverDownloadAndReveal}
          className="group relative rounded-2xl overflow-hidden border border-slate-300/80 dark:border-slate-700/80 bg-gradient-to-b from-slate-850 to-slate-950 shadow-md hover:shadow-lg transition-all cursor-pointer max-w-sm sm:max-w-md w-full"
        >
          <div className="relative h-44 w-full flex flex-col items-center justify-center p-4 text-center">
            <div className="p-3.5 rounded-full bg-white/10 text-white/80 mb-2 group-hover:scale-110 transition-transform">
              <Video className="w-7 h-7 text-sky-400" />
            </div>

            <button
              type="button"
              onClick={handleReceiverDownloadAndReveal}
              disabled={isDownloading}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-md transition-transform group-hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {isDownloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Downloading video...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download & Watch ({formatFileSize(attachment.fileSize)})</span>
                </>
              )}
            </button>
          </div>

          <div className="px-3 py-2 bg-slate-950/90 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300">
            <span className="text-[11px] text-sky-400 font-medium flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5" /> Video message
            </span>
            <span className="text-[11px] text-slate-400 font-mono">
              {formatFileSize(attachment.fileSize)}
            </span>
          </div>
        </div>
      );
    }

    // Video Player (Sender or Downloaded Receiver)
    return (
      <div className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-950 shadow-md min-w-[280px] sm:min-w-[340px] max-w-sm sm:max-w-md w-full animate-in fade-in">
        {mediaUrl && !videoError ? (
          <video
            src={mediaUrl}
            controls
            playsInline
            preload="metadata"
            onError={() => setVideoError(true)}
            className="w-full max-h-80 object-contain bg-black"
          />
        ) : (
          <div
            onClick={executeDownload}
            className="h-44 w-full flex flex-col items-center justify-center gap-2.5 p-4 text-center cursor-pointer bg-gradient-to-b from-slate-900 to-slate-950 hover:bg-slate-900 transition-colors group/vid"
          >
            <div className="p-3.5 rounded-full bg-white/10 text-white/90 group-hover/vid:scale-110 transition-transform shadow-md">
              <Play className="w-6 h-6 ml-0.5 text-sky-400 fill-sky-400" />
            </div>
            <div className="text-center">
              <p className="text-xs font-bold text-slate-200">
                {attachment.fileName || "Video Message"}
              </p>
              <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                {formatFileSize(attachment.fileSize)} • Click to watch
              </p>
            </div>
          </div>
        )}

        <div className="px-3.5 py-2.5 bg-slate-900 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-300">
          <span className="flex items-center gap-1.5 font-bold text-slate-200">
            <Video className="w-3.5 h-3.5 text-sky-400" />
            <span>Video message</span>
          </span>
          <button
            type="button"
            onClick={handleDownloadOnly}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Download video"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>
    );
  }

  // 3. IMAGE ATTACHMENTS
  if (isImage) {
    if (!isSender && !isDownloaded) {
      return (
        <div
          onClick={handleReceiverDownloadAndReveal}
          className="group/dl relative rounded-2xl overflow-hidden border border-slate-300/80 dark:border-slate-700/80 bg-gradient-to-b from-slate-800 to-slate-900 shadow-sm hover:shadow-md transition-all cursor-pointer max-w-sm sm:max-w-md w-full"
        >
          <div className="relative h-48 w-full flex flex-col items-center justify-center p-4 text-center">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs" />
            <div className="relative z-10 flex flex-col items-center gap-3">
              <div className="p-3 rounded-full bg-white/10 text-white/70 mb-0.5">
                <ImageIcon className="w-6 h-6" />
              </div>

              <button
                type="button"
                onClick={handleReceiverDownloadAndReveal}
                disabled={isDownloading}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#4A154B] hover:bg-[#611F69] text-white text-xs font-semibold shadow-md transition-transform group-hover/dl:scale-105 active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isDownloading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Downloading image...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download & Open ({formatFileSize(attachment.fileSize)})</span>
                  </>
                )}
              </button>
              <p className="text-[11px] text-slate-300/90 font-medium truncate max-w-[240px]">
                {attachment.fileName}
              </p>
            </div>
          </div>

          <div className="px-3 py-1.5 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300">
            <span className="text-[10px] text-amber-400 flex items-center gap-1 font-medium">
              <Download className="w-3 h-3" /> Tap to download & view
            </span>
            <span className="text-[10px] text-slate-400 flex-shrink-0">
              {formatFileSize(attachment.fileSize)}
            </span>
          </div>
        </div>
      );
    }

    return (
      <div
        onClick={() => {
          if (mediaUrl && onOpenImage) {
            onOpenImage(attachment, mediaUrl);
          } else {
            handleDownloadOnly({ stopPropagation: () => {} } as any);
          }
        }}
        className="group/img relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900 shadow-xs hover:shadow-md transition-all cursor-pointer max-w-sm sm:max-w-md w-full"
      >
        {mediaUrl ? (
          <div className="relative overflow-hidden bg-slate-100 dark:bg-slate-950">
            <img
              src={mediaUrl}
              alt={attachment.fileName}
              className="w-full max-h-72 object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-black/25 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center gap-3 pointer-events-none">
              <span className="p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors shadow-sm pointer-events-auto cursor-pointer">
                <Download className="w-4 h-4" />
              </span>
            </div>
          </div>
        ) : loading ? (
          <div className="h-44 w-full flex flex-col items-center justify-center gap-2 text-slate-400 bg-slate-100 dark:bg-slate-800">
            <Loader2 className="w-5 h-5 animate-spin text-[#4A154B] dark:text-purple-400" />
            <span className="text-xs">Loading image preview...</span>
          </div>
        ) : (
          <div className="p-4 flex items-center gap-2 text-xs text-slate-500">
            <FileText className="w-4 h-4" />
            <span className="truncate">{attachment.fileName}</span>
          </div>
        )}

        <div className="px-3 py-1.5 bg-white/90 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
          <span className="truncate font-medium text-[11px] max-w-[200px]">
            {attachment.fileName}
          </span>
          <span className="text-[10px] text-slate-400 flex-shrink-0 ml-2">
            {formatFileSize(attachment.fileSize)}
          </span>
        </div>
      </div>
    );
  }

  // 4. GENERAL NON-IMAGE DOCUMENT
  return (
    <div
      onClick={!isSender && !isDownloaded ? handleReceiverDownloadAndReveal : handleDownloadOnly}
      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-850 cursor-pointer shadow-xs transition-all max-w-sm w-full group/file"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="p-2 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-[#4A154B] dark:text-purple-400 flex-shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate group-hover/file:text-[#4A154B] dark:group-hover/file:text-purple-300 transition-colors">
            {attachment.fileName}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5">
            <span>{formatFileSize(attachment.fileSize)}</span>
            {isDownloaded && !isSender && (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-0.5">
                <CheckCircle2 className="w-3 h-3" /> Downloaded
              </span>
            )}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={!isSender && !isDownloaded ? handleReceiverDownloadAndReveal : handleDownloadOnly}
        disabled={isDownloading}
        className="p-1.5 rounded-lg text-slate-400 hover:text-[#4A154B] dark:hover:text-purple-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ml-2 flex-shrink-0 cursor-pointer"
        title={!isSender && !isDownloaded ? "Download & open" : "Download file"}
      >
        {isDownloading ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#4A154B]" />
        ) : (
          <Download className="w-4 h-4" />
        )}
      </button>
    </div>
  );
};
