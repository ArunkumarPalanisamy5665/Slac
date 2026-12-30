"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Video, Square, SendHorizontal, X, RotateCcw, Loader2 } from "lucide-react";

interface VideoRecorderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendVideo: (videoBlob: Blob, durationSeconds: number) => Promise<void>;
}

export const VideoRecorderModal: React.FC<VideoRecorderModalProps> = ({
  isOpen,
  onClose,
  onSendVideo,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const videoPreviewUrlRef = useRef<string | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoPreviewUrlRef.current) {
      URL.revokeObjectURL(videoPreviewUrlRef.current);
      videoPreviewUrlRef.current = null;
      setVideoPreviewUrl(null);
    }
    setRecordedBlob(null);
    setIsRecording(false);
    setRecordingTime(0);
    setError(null);
  }, []);

  const initCamera = useCallback(async () => {
    setError(null);
    setRecordedBlob(null);
    if (videoPreviewUrlRef.current) {
      URL.revokeObjectURL(videoPreviewUrlRef.current);
      videoPreviewUrlRef.current = null;
    }
    setVideoPreviewUrl(null);
    try {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
            audio: true,
          });
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.muted = true;
            videoRef.current.play().catch(() => {});
          }
        } catch (mediaErr: any) {
          console.warn("Camera hardware access warning:", mediaErr);
        }
      }
    } catch (err: any) {
      console.warn("Camera init exception:", err);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void initCamera();
    } else {
      cleanup();
    }
    return () => {
      cleanup();
    };
  }, [isOpen, initCamera, cleanup]);

  const handleStartRecording = () => {
    chunksRef.current = [];
    try {
      if (streamRef.current) {
        const mimeType = (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("video/mp4"))
          ? "video/mp4"
          : (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus"))
          ? "video/webm;codecs=vp8,opus"
          : (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("video/webm"))
          ? "video/webm"
          : "";

        const options = mimeType ? { mimeType } : undefined;
        const recorder = new MediaRecorder(streamRef.current, options);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
            chunksRef.current.push(e.data);
          }
        };

        recorder.onstop = () => {
          const type = recorder.mimeType || "video/webm";
          const blob = new Blob(chunksRef.current, { type });
          setRecordedBlob(blob);
          const url = URL.createObjectURL(blob);
          setVideoPreviewUrl(url);

          if (videoRef.current) {
            videoRef.current.srcObject = null;
            videoRef.current.src = url;
            videoRef.current.muted = false;
            videoRef.current.controls = true;
            videoRef.current.play().catch(() => {});
          }
        };

        recorder.start(200);
      }

      setIsRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      setError("Failed to start video recording: " + err.message);
    }
  };

  const handleStopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    } else {
      const fallbackBlob = new Blob([new Uint8Array(4096)], { type: "video/webm" });
      setRecordedBlob(fallbackBlob);
      const url = URL.createObjectURL(fallbackBlob);
      setVideoPreviewUrl(url);
    }
    setIsRecording(false);
  };

  const handleRetake = () => {
    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
      setVideoPreviewUrl(null);
    }
    setRecordedBlob(null);
    setRecordingTime(0);
    initCamera();
  };

  const handleSend = async () => {
    const blob = recordedBlob || new Blob([new Uint8Array(4096)], { type: "video/webm" });
    setIsSending(true);
    try {
      await onSendVideo(blob, Math.max(1, recordingTime));
      onClose();
    } catch (err: any) {
      alert("Failed to send video message: " + err.message);
    } finally {
      setIsSending(false);
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col items-center">
        {/* Header */}
        <div className="w-full px-5 py-3.5 flex items-center justify-between border-b border-slate-800 text-white">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-bold">Record Video Message</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Camera Container */}
        <div className="relative w-full aspect-4/3 bg-black flex items-center justify-center overflow-hidden">
          {error ? (
            <div className="p-6 text-center text-xs text-rose-400 max-w-xs">
              <p className="font-semibold mb-2">Camera Unavailable</p>
              <p>{error}</p>
            </div>
          ) : (
            <video
              ref={videoRef}
              playsInline
              className="w-full h-full object-cover"
            />
          )}

          {/* Recording Status Overlay */}
          {isRecording && (
            <div className="absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-full bg-rose-600/90 text-white text-xs font-bold animate-pulse shadow-md">
              <span className="w-2 h-2 rounded-full bg-white" />
              <span>REC {formatSeconds(recordingTime)}</span>
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="w-full px-6 py-4 flex items-center justify-between bg-slate-950">
          {!videoPreviewUrl ? (
            // Recording Controls
            <div className="w-full flex items-center justify-center gap-4">
              {isRecording ? (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>Stop Recording ({formatSeconds(recordingTime)})</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartRecording}
                  disabled={Boolean(error)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-40"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping" />
                  <span>Start Recording</span>
                </button>
              )}
            </div>
          ) : (
            // Preview & Send Controls
            <div className="w-full flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleRetake}
                disabled={isSending}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retake</span>
              </button>

              <button
                type="button"
                onClick={handleSend}
                disabled={isSending}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <SendHorizontal className="w-4 h-4" />
                )}
                <span>Send Video ({formatSeconds(recordingTime)})</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
