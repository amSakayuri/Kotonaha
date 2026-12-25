import { createInterface } from "node:readline/promises";

type Category = { id: string; name: string };
type Repository = { repositoryId: string; categories: Category[] };

async function readRepository(repo: string) {
  const url = new URL("https://giscus.app/api/discussions/categories");
  url.searchParams.set("repo", repo);
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) {
    throw new Error(
      `giscus 无法读取 ${repo}（HTTP ${response.status}）。请确认仓库公开，` +
        `在 https://github.com/${repo}/settings 开启 Discussions，` +
        "并在 https://github.com/apps/giscus/installations/new 为此仓库安装或授权 giscus。",
    );
  }
  return (await response.json()) as Repository;
}

export async function giscusEnvironment(): Promise<Record<string, string>> {
  const address = process.env.GISCUS_REPO?.trim();
  if (!address) {
    if (process.env.KOTONAHA_DEPLOY)
      console.warn("未设置 GISCUS_REPO，评论区暂不开放。");
    return {};
  }
  const repo = address
    .replace(/^https:\/\/github\.com\//i, "")
    .replace(/\/$/, "")
    .replace(/\.git$/, "");
  if (
    !/^[a-z\d-]+\/[\w.-]+$/i.test(repo) ||
    repo.endsWith("/..") ||
    repo.endsWith("/.")
  ) {
    throw new Error(
      "GISCUS_REPO 请使用 owner/repository 或 GitHub 仓库 HTTPS 地址。",
    );
  }
  const name = process.env.GISCUS_CATEGORY?.trim() || "Announcements";
  for (;;) {
    try {
      const result = await readRepository(repo);
      const category = result.categories.find(
        (item) => item.name.toLowerCase() === name.toLowerCase(),
      );
      if (!result.repositoryId || !category?.id) {
        throw new Error(
          `请将 GISCUS_CATEGORY 设为 ${repo} 中已有的讨论分类，可选值为 ${result.categories.map((c) => c.name).join("、")}`,
        );
      }
      console.info(`giscus 已连接 ${repo} / ${category.name}`);
      return {
        NEXT_PUBLIC_GISCUS_REPO: repo,
        NEXT_PUBLIC_GISCUS_REPO_ID: result.repositoryId,
        NEXT_PUBLIC_GISCUS_CATEGORY: category.name,
        NEXT_PUBLIC_GISCUS_CATEGORY_ID: category.id,
      };
    } catch (error) {
      if (
        !process.env.KOTONAHA_DEPLOY ||
        !process.stdin.isTTY ||
        process.env.CI
      )
        throw error;
      console.error(error instanceof Error ? error.message : error);
      const prompt = createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      try {
        const answer = await prompt.question(
          "完成 GitHub 授权后按回车重试，输入 q 退出部署。",
        );
        if (answer.trim().toLowerCase() === "q") throw error;
      } finally {
        prompt.close();
      }
    }
  }
}
