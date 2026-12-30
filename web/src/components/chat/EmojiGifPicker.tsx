"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Smile,
  Film,
  Search,
  Loader2,
  X,
  TrendingUp,
  Sparkles,
} from "lucide-react";

interface EmojiGifPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectEmoji: (emoji: string) => void;
  onSelectGif: (gifUrl: string) => void;
  initialTab?: "emoji" | "gif";
  anchorRef?: React.RefObject<HTMLElement | null>;
}

// Curated comprehensive emoji dictionary organized by category
const EMOJI_CATEGORIES = [
  {
    name: "Smileys & Emotion",
    icon: "😀",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "🙃", "😉", "😊",
      "😇", "🥰", "😍", "🤩", "😘", "😗", "😚", "😋", "😛", "😜", "🤪", "😝",
      "🤑", "🤗", "🤭", "🤫", "🤔", "🤐", "🤨", "😐", "😑", "😶", "😏", "😒",
      "🙄", "😬", "🤥", "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕", "🤢",
      "🤮", "🤧", "🥵", "🥶", "🥴", "😵", "🤯", "🤠", "🥳", "🥸", "😎", "🤓",
      "🧐", "😕", "😟", "🙁", "😮", "😯", "😲", "😳", "🥺", "😦", "😧", "😨",
      "😰", "😥", "😢", "😭", "😱", "😖", "😣", "😞", "😓", "😩", "😫", "🥱",
      "😤", "😡", "😠", "🤬", "😈", "👿", "💀", "☠️", "💩", "🤡", "👻", "👽",
    ],
  },
  {
    name: "People & Gestures",
    icon: "👋",
    emojis: [
      "👋", "🤚", "🖐️", "✋", "🖖", "👌", "🤌", "🤏", "✌️", "🤞", "🫰", "🤟",
      "🤘", "🤙", "👈", "👉", "👆", "🖕", "👇", "☝️", "🫵", "👍", "👎", "✊",
      "👊", "🤛", "🤜", "👏", "🙌", "🫶", "👐", "🤲", "🤝", "🙏", "✍️", "💅",
      "🤳", "💪", "🦾", "🦿", "🦵", "🦶", "👂", "🦻", "👃", "🧠", "🫀", "🫁",
      "👀", "👁️", "👅", "👄", "💋", "🫂", "👶", "👧", "🧒", "👦", "👩", "🧑",
      "👨", "👱‍♀️", "👱‍♂️", "👵", "👴", "👮", "🕵️", "💂", "👷", "🤴", "👸", "🦸",
    ],
  },
  {
    name: "Animals & Nature",
    icon: "🐶",
    emojis: [
      "🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐻‍❄️", "🐨", "🐯", "🦁",
      "🐮", "🐷", "🐸", "🐵", "🐒", "🐔", "🐧", "🐦", "🐤", "🦆", "🦅", "🦉",
      "🦇", "🐺", "🐗", "🐴", "🦄", "🐝", "🐛", "🦋", "🐌", "🐞", "🐜", "🪰",
      "🌲", "🌳", "🌴", "🌵", "🌾", "🌿", "🍀", "🍁", "🍂", "🍃", "🍄", "🌹",
      "🌺", "🌸", "🌼", "🌻", "🌞", "🌝", "⭐", "🌟", "✨", "⚡", "🔥", "🌈",
    ],
  },
  {
    name: "Food & Drink",
    icon: "🍕",
    emojis: [
      "🍏", "🍎", "🍐", "🍊", "🍋", "🍌", "🍉", "🍇", "🍓", "🫐", "🍒", "🍑",
      "🍍", "🥥", "🥝", "🍅", "🥑", "🥦", "🌽", "🥕", "🥐", "🍞", "🧀", "🥚",
      "🍳", "🥞", "🧇", "🥓", "🍗", "🍖", "🌭", "🍔", "🍟", "🍕", "🥪", "🌮",
      "🌯", "🥗", "🍝", "🍜", "🍲", "🍛", "🍣", "🍱", "🥟", "🍧", "🍨", "🍦",
      "🍰", "🎂", "🍮", "🍭", "🍬", "🍫", "🍿", "🍩", "🍪", "☕", "🧋", "🍺",
      "🍻", "🥂", "🍷", "🍹",
    ],
  },
  {
    name: "Activities & Sports",
    icon: "⚽",
    emojis: [
      "⚽", "🏀", "🏈", "⚾", "🥎", "🎾", "🏐", "🏉", "🥏", "🎱", "🏓", "🏸",
      "🏒", "🏏", "⛳", "🏹", "🎣", "🥊", "🥋", "🛹", "🛼", "🎿", "🏂", "🏋️",
      "🤸", "🧗", "🚴", "🏇", "🏆", "🥇", "🥈", "🥉", "🏅", "🎖️", "🎪", "🎭",
      "🎨", "🎬", "🎤", "🎧", "🎼", "🎹", "🥁", "🎷", "🎺", "🎸", "🎮", "🎯",
    ],
  },
  {
    name: "Objects & Symbols",
    icon: "💡",
    emojis: [
      "💻", "🖥️", "📱", "📲", "☎️", "📟", "🔋", "🔌", "💡", "🔦", "💸", "💵",
      "💰", "💳", "💎", "🔧", "🔨", "🚀", "🛸", "🚗", "🚲", "✈️", "🚢", "🚦",
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❣️", "💕",
      "💞", "💓", "💗", "💖", "💘", "💝", "💯", "💢", "❗", "❓", "‼️", "⁉️",
      "✅", "❌", "⭕", "🛑", "⚠️", "♻️", "✔️", "➕", "➖", "💲", "🔔", "🎉",
    ],
  },
];

const QUICK_GIF_TAGS = [
  "Trending",
  "Laugh",
  "Thumbs Up",
  "Party",
  "Clap",
  "Dance",
  "Love",
  "Shocked",
  "Bye",
  "Yes",
];

const GIPHY_API_KEY = "sXpGFDGZs0Dv1mmNFvYaGUvYwKX0PWIh";

const FALLBACK_GIFS = [
  {
    id: "fb-1",
    title: "Cheers & Celebration",
    images: {
      fixed_height: { url: "https://media.giphy.com/media/okfvUCpgArv3y/200.gif" },
      fixed_height_small: { url: "https://media.giphy.com/media/okfvUCpgArv3y/200.gif" },
    },
  },
  {
    id: "fb-2",
    title: "Thumbs Up Awesome",
    images: {
      fixed_height: { url: "https://media.giphy.com/media/111ebonMs90YLu/200.gif" },
      fixed_height_small: { url: "https://media.giphy.com/media/111ebonMs90YLu/200.gif" },
    },
  },
  {
    id: "fb-3",
    title: "Laughing Out Loud",
    images: {
      fixed_height: { url: "https://media.giphy.com/media/3oEjHAUOqG3lSS0f1C/200.gif" },
      fixed_height_small: { url: "https://media.giphy.com/media/3oEjHAUOqG3lSS0f1C/200.gif" },
    },
  },
  {
    id: "fb-4",
    title: "Applause Clapping",
    images: {
      fixed_height: { url: "https://media.giphy.com/media/nbvFVPiEiJH6Q/200.gif" },
      fixed_height_small: { url: "https://media.giphy.com/media/nbvFVPiEiJH6Q/200.gif" },
    },
  },
  {
    id: "fb-5",
    title: "Party Dancing",
    images: {
      fixed_height: { url: "https://media.giphy.com/media/blSTtZehjAZ8I/200.gif" },
      fixed_height_small: { url: "https://media.giphy.com/media/blSTtZehjAZ8I/200.gif" },
    },
  },
  {
    id: "fb-6",
    title: "Shocked Wow",
    images: {
      fixed_height: { url: "https://media.giphy.com/media/5VKbvrjxpVJCM/200.gif" },
      fixed_height_small: { url: "https://media.giphy.com/media/5VKbvrjxpVJCM/200.gif" },
    },
  },
];

export const EmojiGifPicker: React.FC<EmojiGifPickerProps> = ({
  isOpen,
  onClose,
  onSelectEmoji,
  onSelectGif,
  initialTab = "emoji",
}) => {
  const [activeTab, setActiveTab] = useState<"emoji" | "gif">(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState(0);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // GIF states with instant fallback
  const [gifs, setGifs] = useState<any[]>(FALLBACK_GIFS);
  const [loadingGifs, setLoadingGifs] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState("Trending");

  const pickerRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isOpen, onClose]);

  // Fetch Giphy GIFs
  useEffect(() => {
    if (!isOpen || activeTab !== "gif") return;

    let active = true;
    setLoadingGifs(true);

    const term = gifQuery.trim() || (selectedTag === "Trending" ? "" : selectedTag);
    const endpoint = term
      ? `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_API_KEY}&q=${encodeURIComponent(
          term
        )}&limit=24&rating=g`
      : `https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_API_KEY}&limit=24&rating=g`;

    fetch(endpoint)
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.data) {
          setGifs(data.data);
        }
      })
      .catch((err) => {
        console.error("Giphy fetch failed:", err);
      })
      .finally(() => {
        if (active) setLoadingGifs(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, activeTab, gifQuery, selectedTag]);

  if (!isOpen) return null;

  // Filter emojis based on query
  const filteredCategories = searchQuery.trim()
    ? EMOJI_CATEGORIES.map((cat) => ({
        ...cat,
        emojis: cat.emojis.filter((e) => e.includes(searchQuery.trim())),
      })).filter((cat) => cat.emojis.length > 0)
    : EMOJI_CATEGORIES;

  return (
    <div
      ref={pickerRef}
      className="absolute bottom-full mb-2 left-2 sm:left-4 z-50 w-[320px] sm:w-[380px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col h-[400px] animate-in fade-in zoom-in-95 duration-150"
    >
      {/* Header Tabs */}
      <div className="flex items-center justify-between px-3 pt-2.5 pb-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
        <div className="flex items-center gap-1 bg-slate-200/60 dark:bg-slate-800 p-0.5 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab("emoji")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === "emoji"
                ? "bg-white dark:bg-slate-700 text-[#4F46E5] dark:text-purple-300 shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Smile className="w-3.5 h-3.5" /> Emojis
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("gif")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === "gif"
                ? "bg-white dark:bg-slate-700 text-[#4F46E5] dark:text-purple-300 shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Film className="w-3.5 h-3.5" /> GIFs
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* TAB 1: EMOJI PICKER */}
      {activeTab === "emoji" && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Search Bar */}
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search emojis..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-100 dark:bg-slate-800/80 border-none text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#4F46E5] dark:focus:ring-purple-400"
              />
            </div>
          </div>

          {/* Category Bar */}
          {!searchQuery && (
            <div className="flex items-center gap-1 px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar">
              {EMOJI_CATEGORIES.map((cat, idx) => (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => setActiveCategory(idx)}
                  className={`p-1.5 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                    activeCategory === idx ? "bg-slate-100 dark:bg-slate-800 scale-110" : ""
                  }`}
                  title={cat.name}
                >
                  {cat.icon}
                </button>
              ))}
            </div>
          )}

          {/* Emoji Grid */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
            {filteredCategories.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-xs text-slate-400">
                <span>No emojis found</span>
              </div>
            ) : (
              filteredCategories.map((cat, cIdx) => (
                <div key={cat.name} className="space-y-1">
                  <div className="text-[11px] font-semibold text-slate-400 px-1 sticky top-0 bg-white/90 dark:bg-slate-900/90 py-0.5 backdrop-blur-xs">
                    {cat.name}
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {cat.emojis.map((emoji, eIdx) => (
                      <button
                        key={`${cIdx}-${eIdx}`}
                        type="button"
                        onClick={() => {
                          onSelectEmoji(emoji);
                          onClose();
                        }}
                        className="h-8 w-8 flex items-center justify-center text-lg rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:scale-125 active:scale-95 transition-all cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ONLINE GIF PICKER */}
      {activeTab === "gif" && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Search Bar */}
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                placeholder="Search GIPHY GIFs..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-100 dark:bg-slate-800/80 border-none text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#4F46E5] dark:focus:ring-purple-400"
              />
            </div>
          </div>

          {/* Quick Category Chips */}
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar">
            {QUICK_GIF_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setSelectedTag(tag);
                  setGifQuery("");
                }}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedTag === tag && !gifQuery
                    ? "bg-[#4F46E5] text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          {/* GIFs Grid */}
          <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
            {loadingGifs ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin text-[#4F46E5] dark:text-purple-400" />
                <span>Loading trending GIFs...</span>
              </div>
            ) : gifs.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-xs text-slate-400">
                <span>No GIFs found</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {gifs.map((gif) => {
                  const mediaUrl =
                    gif.images?.fixed_height?.url ||
                    gif.images?.downsized_medium?.url ||
                    gif.images?.original?.url;
                  const previewUrl =
                    gif.images?.fixed_height_small?.url ||
                    gif.images?.preview_gif?.url ||
                    mediaUrl;

                  return (
                    <button
                      key={gif.id}
                      type="button"
                      onClick={() => {
                        onSelectGif(mediaUrl);
                        onClose();
                      }}
                      className="group/gif relative h-28 w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-800/80 hover:shadow-md transition-all cursor-pointer"
                      title={gif.title || "Send GIF"}
                    >
                      <img
                        src={previewUrl}
                        alt={gif.title || "GIF"}
                        className="w-full h-full object-cover group-hover/gif:scale-105 transition-transform duration-200"
                        loading="eager"
                      />
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/gif:opacity-100 transition-opacity flex items-center justify-center">
                        <span className="text-[10px] font-bold text-white bg-black/60 px-2 py-0.5 rounded-full">
                          Send GIF
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* GIPHY Attribution Footer */}
          <div className="px-3 py-1 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
            <span className="flex items-center gap-1 font-medium">
              <Sparkles className="w-3 h-3 text-amber-500" /> Powered by GIPHY
            </span>
            <span>Tap to send</span>
          </div>
        </div>
      )}
    </div>
  );
};
