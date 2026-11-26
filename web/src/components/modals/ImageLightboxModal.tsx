"use client";

import React, { useEffect } from "react";
import { X, Download, ExternalLink } from "lucide-react";
import { Attachment } from "../../lib/types";

interface ImageLightboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  attachment: Attachment | null;
  imageUrl: string | null;
  onDownload: (att: Attachment) => void;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  isOpen,
  onClose,
  attachment,
  imageUrl,
  onDownload,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !attachment || !imageUrl) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex flex-col items-center justify-between p-4 sm:p-6 animate-in fade-in duration-200"
    >
      {/* Top Header Controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl flex items-center justify-between text-white py-2 px-4 rounded-xl bg-black/40 backdrop-blur-md border border-white/10"
      >
        <div className="min-w-0 pr-4">
          <p className="text-sm font-semibold truncate">{attachment.fileName}</p>
          <p className="text-[11px] text-white/60">
            {attachment.mimeType || "image"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onDownload(attachment)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white transition-colors cursor-pointer"
            title="Download image"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>

          <a
            href={imageUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white transition-colors cursor-pointer"
            title="Open in new tab"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Open full</span>
          </a>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer ml-1"
            title="Close viewer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Image View */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex-1 flex items-center justify-center p-2 sm:p-4 max-w-5xl w-full"
      >
        <img
          src={imageUrl}
          alt={attachment.fileName}
          className="max-h-[75vh] max-w-full object-contain rounded-xl shadow-2xl border border-white/10"
        />
      </div>

      {/* Bottom Hint */}
      <div className="text-[11px] text-white/60 text-center pb-2">
        Click anywhere outside or press Esc to close
      </div>
    </div>
  );
};
