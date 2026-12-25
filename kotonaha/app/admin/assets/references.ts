import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import { request } from "../api";
import { readAll, articleLabel, type Entry, type Article } from "../posts/api";
import { readFriends } from "../friends/api";
import { readProjects, validUrl } from "../projects/api";
import type { Reference } from "./api";

const parser = unified().use(remarkParse).use(remarkGfm);

function imageUrls(markdown: string) {
  const root = parser.parse(markdown);
  const definitions = new Map<string, string>();
  const ids: string[] = [];
  const urls: string[] = [];
  function visit(node: (typeof root.children)[number]) {
    if (node.type === "image") urls.push(node.url);
    if (node.type === "imageReference") ids.push(node.identifier);
    if (node.type === "definition" && !definitions.has(node.identifier))
      definitions.set(node.identifier, node.url);
    if ("children" in node) node.children.forEach(visit);
  }
  root.children.forEach(visit);
  for (const id of ids) {
    const url = definitions.get(id);
    if (url) urls.push(url);
  }
  return urls;
}

type Site = {
  avatarUrl: string | null;
  introductionMarkdown: string;
  aboutMarkdown: string;
};

export async function references(
  signal: AbortSignal,
  includeArticles: boolean,
) {
  const images = new Map<string, Reference>();
  function add(url: string | null, source: string) {
    if (!url || !validUrl(url)) return;
    const name = url.split(/[?#]/)[0].split("/").pop() || source;
    const image = images.get(url) ?? { url, name, sources: [] as string[] };
    if (!image.sources.includes(source)) image.sources.push(source);
    images.set(url, image);
  }
  function scan(text: string, source: string) {
    for (const url of imageUrls(text)) add(url, source);
  }
  const [site, projects, friends] = await Promise.all([
    request<Site>("site/settings", { signal }),
    readProjects(signal),
    readFriends(signal),
  ]);
  for (const friend of friends) add(friend.avatar, friend.name + " · 友链头像");
  add(site.avatarUrl, "站点头像");
  scan(site.introductionMarkdown, "站点介绍");
  scan(site.aboutMarkdown, "关于页面");
  for (const project of projects) {
    const title = project.nameZh || project.nameEn || "未命名项目";
    add(project.logoUrl, title + " · 图标");
    add(project.coverImageUrl, title + " · 封面");
  }
  if (includeArticles) {
    const entries = await readAll<Entry>("articles", signal);
    // 限制同时读取的文章数，扫描完一篇即释放正文。
    for (let i = 0; i < entries.length; i += 4) {
      const articles = await Promise.all(
        entries.slice(i, i + 4).map((entry) =>
          request<Article>("articles/" + encodeURIComponent(entry.id), {
            signal,
          }),
        ),
      );
      for (const article of articles) {
        for (const translation of article.translations)
          scan(
            translation.markdown,
            (translation.title || articleLabel(article)) +
              " · " +
              translation.language,
          );
      }
    }
  }
  return Array.from(images.values());
}
