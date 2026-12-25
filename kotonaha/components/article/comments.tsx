"use client";

import Giscus, { type Repo } from "@giscus/react";
import { useLocale, useT, useTheme } from "@/lib/preferences";

const repo = process.env.NEXT_PUBLIC_GISCUS_REPO;
const repoId = process.env.NEXT_PUBLIC_GISCUS_REPO_ID;
const category = process.env.NEXT_PUBLIC_GISCUS_CATEGORY;
const categoryId = process.env.NEXT_PUBLIC_GISCUS_CATEGORY_ID;

function isRepo(value?: string): value is Repo {
  return !!value && /^[\w.-]+\/[\w.-]+$/.test(value);
}

const config =
  isRepo(repo) && repoId && category && categoryId
    ? { repo, repoId, category, categoryId }
    : null;
export const commentsEnabled = !!config;

export function Comments({ articleId }: { articleId: string }) {
  const t = useT();
  const [locale] = useLocale();
  const [theme] = useTheme();
  return (
    <section
      id="comments"
      tabIndex={-1}
      aria-labelledby="comments-title"
      className="mt-16 scroll-mt-24 border-t border-rule pt-7 focus:outline-none"
    >
      <h2 id="comments-title" className="mb-6 text-xl font-semibold">
        {t("post.comments")}
      </h2>
      {config ? (
        <Giscus
          {...config}
          mapping="specific"
          term={"article-" + articleId}
          strict="1"
          reactionsEnabled="1"
          inputPosition="top"
          theme={theme === "sumi" ? "transparent_dark" : "light"}
          lang={locale}
          loading="lazy"
        />
      ) : (
        <p className="text-sm text-ink-secondary">{t("post.noComments")}</p>
      )}
    </section>
  );
}
