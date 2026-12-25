import type { Novel, Prisma } from "../../build/generated/prisma/client.mjs";
import { AuthHttpError } from "../auth/contract.mjs";
import type { Database } from "../database.mjs";
import { chapterOrder, pagination, publicArticle } from "./service.mjs";

const publicNovel = { chapters: { some: publicArticle } } satisfies Prisma.NovelWhereInput;
const firstPublishedChapter = {
  where: publicArticle, orderBy: chapterOrder, take: 1, select: { id: true },
} satisfies Prisma.ArticleFindManyArgs;
const novelOrder = [{ titleZh: "asc" }, { id: "asc" }] satisfies Prisma.NovelOrderByWithRelationInput[];

async function withChapterStats(database: Pick<Database, "article">, novels: (Novel & { chapters: { id: string }[] })[]) {
  if (!novels.length) return [];
  const stats = await database.article.groupBy({
    by: ["novelId"],
    where: { ...publicArticle, novelId: { in: novels.map(({ id }) => id) } },
    _count: { _all: true },
    _max: { firstPublishedAt: true },
  });
  const byNovel = new Map(stats.map((stat) => [stat.novelId, stat]));
  return novels.map(({ chapters, ...novel }) => {
    const totals = byNovel.get(novel.id)!;
    return {
      ...novel,
      chapterCount: totals._count._all,
      firstChapterId: chapters[0].id,
      latestChapterAt: totals._max.firstPublishedAt!.toISOString(),
    };
  });
}

export async function listPublicNovels(database: Database, query: { page?: string; limit?: string }) {
  const { page, limit, take, skip } = pagination(query);
  return database.$transaction(async (transaction) => {
    const novels = await transaction.novel.findMany({
      where: publicNovel, take, skip, orderBy: novelOrder,
      include: { chapters: firstPublishedChapter },
    });
    const items = await withChapterStats(transaction, novels);
    const total = await transaction.novel.count({ where: publicNovel });
    return { items, page, limit, total };
  }, { isolationLevel: "RepeatableRead" });
}

export async function getPublicNovel(database: Database, id: string) {
  return database.$transaction(async (transaction) => {
    const novel = await transaction.novel.findFirst({
      where: { id, ...publicNovel }, include: { chapters: firstPublishedChapter },
    });
    if (!novel) throw new AuthHttpError(404, "NOT_FOUND", "Novel not found.");
    const [result] = await withChapterStats(transaction, [novel]);
    return result;
  }, { isolationLevel: "RepeatableRead" });
}

export async function listAdminNovels(database: Database, query: { page?: string; limit?: string }) {
  const { page, limit, take, skip } = pagination(query);
  const [items, total] = await database.$transaction([
    database.novel.findMany({ take, skip, orderBy: novelOrder }),
    database.novel.count(),
  ], { isolationLevel: "RepeatableRead" });
  return { items, page, limit, total };
}
