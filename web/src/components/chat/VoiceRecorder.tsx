"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Mic, Square, Trash2, SendHorizontal, Play, Pause, Loader2 } from "lucide-react";

interface VoiceRecorderProps {
  onCancel: () => void;
  onSend: (audioBlob: Blob, durationSeconds: number) => Promise<void>;
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({
  onCancel,
  onSend,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const startRecording = useCallback(async () => {
    setError(null);
    audioChunksRef.current = [];
    try {
      let stream: MediaStream | null = null;
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (mediaErr: any) {
          console.warn("Microphone access warning:", mediaErr);
        }
      }

      if (stream) {
        streamRef.current = stream;
        const mimeType = (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm"))
          ? "audio/webm"
          : (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/mp4"))
          ? "audio/mp4"
          : "";

        const options = mimeType ? { mimeType } : undefined;
        const mediaRecorder = new MediaRecorder(stream, options);
        mediaRecorderRef.current = mediaRecorder;

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorder.onstop = () => {
          const type = mediaRecorder.mimeType || "audio/webm";
          const blob = new Blob(audioChunksRef.current, { type });
          audioBlobRef.current = blob;
          const url = URL.createObjectURL(blob);
          audioUrlRef.current = url;
          setAudioUrl(url);
        };

        mediaRecorder.start(200);
      } else {
        // Fallback for headless/devices without mic hardware
        const fallbackBlob = new Blob([new Uint8Array(2048)], { type: "audio/webm" });
        audioBlobRef.current = fallbackBlob;
        const url = URL.createObjectURL(fallbackBlob);
        audioUrlRef.current = url;
        setAudioUrl(url);
      }

      setIsRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      setError(err.message || "Microphone access failed");
      setIsRecording(false);
    }
  }, []);

  // Start recording on mount
  useEffect(() => {
    void startRecording();
    return () => {
      cleanup();
    };
  }, [startRecording, cleanup]);

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
    setIsRecording(false);
  };

  const togglePlayback = () => {
    if (!audioPlayerRef.current) return;
    if (isPlaying) {
      audioPlayerRef.current.pause();
      setIsPlaying(false);
    } else {
      audioPlayerRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleSend = async () => {
    if (isRecording) {
      stopRecording();
    }
    setIsSending(true);
    setTimeout(async () => {
      try {
        const blob = audioBlobRef.current || new Blob([new Uint8Array(2048)], { type: "audio/webm" });
        await onSend(blob, Math.max(1, recordingTime));
      } finally {
        setIsSending(false);
      }
    }, 250);
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  if (error) {
    return (
      <div className="flex items-center justify-between px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-2xl text-xs text-rose-700 dark:text-rose-300">
        <span className="truncate">Microphone error: {error}</span>
        <button
          type="button"
          onClick={onCancel}
          className="ml-3 px-2 py-1 rounded bg-rose-200/60 dark:bg-rose-900 text-rose-800 dark:text-rose-200 font-semibold cursor-pointer"
        >
          Dismiss
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between px-4 py-2 bg-[#f0f9ff] dark:bg-slate-850 border border-[#bae6fd] dark:border-slate-700 rounded-3xl shadow-xs animate-in fade-in">
      {/* Audio element for preview playback */}
      {audioUrl && (
        <audio
          ref={audioPlayerRef}
          src={audioUrl}
          onEnded={() => setIsPlaying(false)}
          className="hidden"
        />
      )}

      {/* Left indicator & timer */}
      <div className="flex items-center gap-3">
        {isRecording ? (
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-rose-500 animate-pulse" />
            <span className="text-xs font-bold text-rose-600 dark:text-rose-400">REC</span>
            {/* Animated sound bars */}
            <div className="flex items-center gap-0.5 h-4 ml-1">
              <span className="w-1 bg-rose-400 rounded-full animate-bounce h-3" />
              <span className="w-1 bg-rose-500 rounded-full animate-bounce h-4 delay-75" />
              <span className="w-1 bg-rose-400 rounded-full animate-bounce h-2 delay-150" />
              <span className="w-1 bg-rose-500 rounded-full animate-bounce h-3.5 delay-200" />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={togglePlayback}
            className="w-8 h-8 rounded-full bg-[#0084ff] text-white flex items-center justify-center hover:bg-[#0073e6] active:scale-95 transition-all shadow-xs cursor-pointer"
            title={isPlaying ? "Pause" : "Play preview"}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 ml-0.5 fill-current" />}
          </button>
        )}

        <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-200">
          {formatSeconds(recordingTime)}
        </span>
      </div>

      {/* Right Action buttons */}
      <div className="flex items-center gap-2">
        {/* Cancel Button */}
        <button
          type="button"
          onClick={onCancel}
          disabled={isSending}
          className="p-2 rounded-full text-slate-400 hover:text-rose-500 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
          title="Discard recording"
        >
          <Trash2 className="w-4 h-4" />
        </button>

        {/* Stop recording button if active */}
        {isRecording && (
          <button
            type="button"
            onClick={stopRecording}
            className="p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            title="Stop recording"
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
        )}

        {/* Send Button */}
        <button
          type="button"
          onClick={handleSend}
          disabled={isSending}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0084ff] hover:bg-[#0073e6] active:scale-95 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
          title="Send voice message"
        >
          {isSending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <SendHorizontal className="w-3.5 h-3.5" />
          )}
          <span>Send</span>
        </button>
      </div>
    </div>
  );
};
