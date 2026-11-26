"use client";

import React, { useMemo } from "react";

export function formatRichText(raw: string): string {
  if (!raw) return "";

  let text = raw;

  // 1. Extract and protect code blocks (```...```)
  const codeBlocks: string[] = [];
  text = text.replace(/```([a-z0-9_-]*)\n?([\s\S]*?)```/gi, (_, _lang, code) => {
    const idx = codeBlocks.length;
    const escaped = code
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
    codeBlocks.push(
      `<pre class="my-1.5 p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto max-w-full whitespace-pre-wrap [word-break:break-all] border border-slate-800"><code>${escaped.trim()}</code></pre>`
    );
    return `###CODEBLOCK_${idx}###`;
  });

  // 2. Extract and protect inline code (`...`)
  const inlineCodes: string[] = [];
  text = text.replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = inlineCodes.length;
    const escaped = code
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    inlineCodes.push(
      `<code class="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/70 font-mono text-xs text-purple-700 dark:text-purple-300 font-semibold [word-break:break-all]">${escaped}</code>`
    );
    return `###INLINECODE_${idx}###`;
  });

  // 3. Escape ALL HTML in user text to prevent DOM injection / layout corruption
  text = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  // 4. Process Markdown links [title](url)
  text = text.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-[#0084ff] dark:text-sky-400 underline font-medium hover:underline [word-break:break-all]">$1</a>'
  );

  // 5. Autolink standalone clean URLs (must be bounded by space or start/end of line)
  text = text.replace(
    /(^|[\s(])(https?:\/\/[a-zA-Z0-9][-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b[-a-zA-Z0-9()@:%_+.~#?&//=]*)(?=[\s)]|$)/gi,
    '$1<a href="$2" target="_blank" rel="noopener noreferrer" class="text-[#0084ff] dark:text-sky-400 underline font-medium hover:underline [word-break:break-all]">$2</a>'
  );

  // 6. Process Bold + Italic (***text*** or ___text___)
  text = text.replace(/(\*\*\*|___)(.+?)\1/g, "<strong><em>$2</em></strong>");

  // 7. Process Bold (**text** or __text__)
  text = text.replace(/(\*\*|__)(.+?)\1/g, "<strong>$2</strong>");

  // 8. Process Italic (*text* or _text_)
  text = text.replace(/(\*|_)(.+?)\1/g, "<em>$2</em>");

  // 9. Process Strikethrough (~~text~~)
  text = text.replace(/~~(.+?)~~/g, '<del class="line-through opacity-75">$1</del>');

  // 10. Process Markdown Blockquotes (> text)
  text = text.replace(
    /(?:^|<br\/>)(?:&gt;[ \t].+(?:<br\/>&gt;[ \t].+)*)/g,
    (match) => {
      const content = match
        .replace(/^(?:<br\/>)?/, "")
        .split(/<br\/>/)
        .map((line) => line.replace(/^&gt;[ \t]?/, ""))
        .join("<br/>");
      return `<blockquote class="border-l-3 border-[#0084ff] pl-3 py-1 my-1.5 italic text-slate-600 dark:text-slate-300 bg-sky-50/50 dark:bg-sky-950/20 rounded-r">${content}</blockquote>`;
    }
  );

  // 11. Process Markdown Unordered Lists (- item or * item)
  text = text.replace(
    /(?:^|\n)(?:[*-][ \t].+(?:\n[*-][ \t].+)*)/g,
    (match) => {
      const items = match
        .trim()
        .split(/\n/)
        .map((line) => `<li>${line.replace(/^[*-][ \t]+/, "")}</li>`)
        .join("");
      return `<ul class="list-disc pl-5 my-1.5 space-y-0.5">${items}</ul>`;
    }
  );

  // 12. Restore inline codes
  text = text.replace(
    /###INLINECODE_(\d+)###/g,
    (_, idx) => inlineCodes[parseInt(idx, 10)] || ""
  );

  // 13. Restore code blocks
  text = text.replace(
    /###CODEBLOCK_(\d+)###/g,
    (_, idx) => codeBlocks[parseInt(idx, 10)] || ""
  );

  // 14. Convert newlines to <br/>
  text = text.replace(/\n/g, "<br/>");

  return text;
}

interface RichTextRendererProps {
  content: string;
  className?: string;
}

export const RichTextRenderer: React.FC<RichTextRendererProps> = ({
  content,
  className = "",
}) => {
  const renderedHtml = useMemo(() => formatRichText(content), [content]);

  return (
    <div
      className={`slac-rich-text min-w-0 max-w-full leading-relaxed break-words [overflow-wrap:anywhere] [word-break:break-word] ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
