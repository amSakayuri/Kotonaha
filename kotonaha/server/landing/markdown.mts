import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import type { ArticleLanguage } from "../../build/generated/prisma/enums.mjs";

const markdownParser = unified().use(remarkParse).use(remarkGfm).freeze();
const wordSegmenters = {
  zh: new Intl.Segmenter("zh", { granularity: "word" }),
  en: new Intl.Segmenter("en", { granularity: "word" }),
};
const blockParents = new Set(["root", "blockquote", "list", "listItem", "table", "tableRow", "footnoteDefinition"]);
const excerptLength = 160;
const wordsPerMinute = 220;
const hanCharacters = /\p{Script=Han}/gu;

type MarkdownNode = { type: string; value?: string; children?: readonly MarkdownNode[] };

function plainText(node: MarkdownNode): string {
  if (node.type === "text" || node.type === "inlineCode") return node.value ?? "";
  if (node.type === "break") return " ";
  return node.children?.map(plainText).join(blockParents.has(node.type) ? " " : "") ?? "";
}

export function markdownText(markdown: string) {
  return plainText(markdownParser.parse(markdown)).replace(/\s+/gu, " ").trim();
}

function countWords(text: string, language: ArticleLanguage) {
  let count = 0;
  for (const word of wordSegmenters[language].segment(text)) {
    if (word.isWordLike) count++;
  }
  return count;
}

function countChineseText(text: string) {
  return (text.match(hanCharacters)?.length ?? 0) + countWords(text.replace(hanCharacters, " "), "zh");
}

export function markdownWordCount(markdown: string, language: ArticleLanguage) {
  const text = markdownText(markdown);
  return language === "zh" ? countChineseText(text) : countWords(text, language);
}

export function describeMarkdown(markdown: string, language: ArticleLanguage) {
  const text = markdownText(markdown);
  const segmentedWords = countWords(text, language);
  const wordCount = language === "zh" ? countChineseText(text) : segmentedWords;
  const characters = Array.from(text);
  const summary = characters.length > excerptLength
    ? characters.slice(0, excerptLength - 1).join("").trimEnd() + "…"
    : text || null;
  return { summary, wordCount, readingMinutes: Math.ceil(segmentedWords / wordsPerMinute) };
}
