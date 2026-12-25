import { useEffect, useState } from "react";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { ContentLang } from "@/lib/i18n";

const parser = unified().use(remarkParse).use(remarkGfm);
const blocks = new Set([
  "root",
  "blockquote",
  "list",
  "listItem",
  "table",
  "tableRow",
  "footnoteDefinition",
]);
type Node = { type: string; value?: string; children?: Node[] };

function plain(node: Node): string {
  if (node.type === "text" || node.type === "inlineCode")
    return node.value ?? "";
  if (node.type === "break") return " ";
  return node.children?.map(plain).join(blocks.has(node.type) ? " " : "") ?? "";
}

// 与文章列表保持一致，中文按汉字和其他词计数，阅读时间按分词结果估算。
function measure(markdown: string, language: ContentLang) {
  const text = plain(parser.parse(markdown)).replace(/\s+/gu, " ").trim();
  const segmenter = new Intl.Segmenter(language, { granularity: "word" });
  function count(input: string) {
    let total = 0;
    for (const token of segmenter.segment(input)) if (token.isWordLike) total++;
    return total;
  }
  const words = count(text);
  const han = /\p{Script=Han}/gu;
  const length =
    language === "zh"
      ? (text.match(han)?.length ?? 0) + count(text.replace(han, " "))
      : words;
  return (
    length.toLocaleString("zh-CN") +
    (language === "zh" ? " 字" : " 词") +
    " · 约 " +
    Math.ceil(words / 220) +
    " 分钟"
  );
}

export function ReadingStats({
  markdown,
  language,
}: {
  markdown: string;
  language: ContentLang;
}) {
  const [stats, setStats] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setStats(measure(markdown, language)), 450);
    return () => clearTimeout(timer);
  }, [markdown, language]);
  return <span className="text-xs text-ink-tertiary">{stats}</span>;
}
