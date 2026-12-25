import Link from "next/link";
import { T } from "@/components/site/t";
import type { ArticleType } from "@/lib/api/public";
import type { ContentLang } from "@/lib/i18n";

const types: ArticleType[] = ["short", "discussion", "novel", "essay"];
export function parseType(value: unknown, posts = false) {
  return types.find(
    (type) =>
      type === value && (!posts || type === "short" || type === "discussion"),
  );
}

export function indexHref(
  path: string,
  lang: ContentLang,
  type?: ArticleType,
  year?: string,
) {
  const query = new URLSearchParams({ lang });
  if (type) query.set("type", type);
  if (year) query.set("year", year);
  return path + "?" + query;
}

export function Filters({
  path,
  lang,
  type,
  year,
}: {
  path: "/posts" | "/archive";
  lang: ContentLang;
  type?: ArticleType;
  year?: string;
}) {
  const options = path === "/posts" ? types.slice(0, 2) : types;
  return (
    <nav className="flex flex-wrap gap-x-6 border-b border-rule text-[15px]">
      {[undefined, ...options].map((option) => (
        <Link
          key={option ?? "all"}
          className="ink-link -mb-px border-b border-transparent py-3 text-ink-secondary aria-[current=page]:border-accent aria-[current=page]:text-accent"
          aria-current={option === type ? "page" : undefined}
          href={indexHref(path, lang, option, year)}
        >
          <T k={option ? `type.${option}` : "posts.all"} />
        </Link>
      ))}
    </nav>
  );
}
