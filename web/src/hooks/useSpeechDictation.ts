"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type DictationLanguage = "en-US" | "en-IN" | "ta-IN" | "hi-IN";

interface UseSpeechDictationOptions {
  language?: DictationLanguage;
  onFinalText: (text: string) => void;
}

export function useSpeechDictation({
  language = "en-US",
  onFinalText,
}: UseSpeechDictationOptions) {
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const onFinalTextRef = useRef(onFinalText);

  useEffect(() => {
    onFinalTextRef.current = onFinalText;
  }, [onFinalText]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    setIsSupported(Boolean(SpeechRec));

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setInterimText("");
  }, []);

  const toggle = useCallback(() => {
    if (isListening) {
      stop();
      return;
    }
    setError(null);
    const SpeechRec =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRec) {
      setError("Speech dictation is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      let interim = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) {
          finalChunk += transcript;
        } else {
          interim += transcript;
        }
      }
      setInterimText(interim);
      if (finalChunk.trim()) {
        onFinalTextRef.current(finalChunk.trim());
      }
    };

    recognition.onerror = (event: any) => {
      setError(event?.error || "Dictation error");
      setIsListening(false);
      setInterimText("");
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimText("");
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch (err: any) {
      setError(err?.message || "Could not start microphone");
      setIsListening(false);
    }
  }, [isListening, language, stop]);

  return {
    isSupported,
    isListening,
    interimText,
    error,
    toggle,
    stop,
  };
}
