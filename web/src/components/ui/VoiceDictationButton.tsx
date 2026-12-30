"use client";

import React, { useState } from "react";
import { Mic, MicOff } from "lucide-react";
import {
  DictationLanguage,
  useSpeechDictation,
} from "../../hooks/useSpeechDictation";

interface VoiceDictationButtonProps {
  onTranscript: (text: string) => void;
  className?: string;
}

const LANG_OPTIONS: Array<{ value: DictationLanguage; label: string }> = [
  { value: "en-US", label: "EN-US" },
  { value: "en-IN", label: "EN-IN" },
  { value: "ta-IN", label: "தமிழ்" },
  { value: "hi-IN", label: "हिंदी" },
];

export const VoiceDictationButton: React.FC<VoiceDictationButtonProps> = ({
  onTranscript,
  className = "",
}) => {
  const [language, setLanguage] = useState<DictationLanguage>("en-US");
  const { isSupported, isListening, interimText, error, toggle } =
    useSpeechDictation({
      language,
      onFinalText: onTranscript,
    });

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value as DictationLanguage)}
        aria-label="Dictation language"
        className="text-[10px] font-semibold px-1.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
      >
        {LANG_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={toggle}
        disabled={!isSupported}
        title={
          !isSupported
            ? "Browser speech dictation unavailable"
            : isListening
              ? "Stop dictation"
              : "Start voice-to-text dictation"
        }
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
          isListening
            ? "bg-rose-600 text-white animate-pulse"
            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white"
        }`}
      >
        {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        {isListening ? "Listening..." : "Dictate"}
      </button>
      {interimText && (
        <span className="text-[11px] italic text-teal-600 dark:text-teal-400 truncate max-w-[160px]">
          {interimText}
        </span>
      )}
      {error && (
        <span className="text-[10px] text-rose-500 truncate max-w-[140px]">
          {error}
        </span>
      )}
    </div>
  );
};
