import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton, Pagination } from "@/components/article/list";
import { FriendAvatar } from "@/components/site/friend-avatar";
import { T } from "@/components/site/t";
import { getFriends } from "@/lib/api/public";

export const metadata: Metadata = { title: "友链" };

export default function FriendsPage({ searchParams }: PageProps<"/friends">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-16 pb-32 sm:px-8 lg:pt-24">
      <Suspense fallback={<ListSkeleton />}>
        <Friends searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Friends({
  searchParams,
}: Pick<PageProps<"/friends">, "searchParams">) {
  const { page } = await searchParams;
  const raw = Number(Array.isArray(page) ? page[0] : page);
  const data = await getFriends(
    Number.isInteger(raw) && raw >= 1 && raw <= 10000 ? raw : 1,
    24,
  );
  const pages = data ? Math.ceil(data.total / data.limit) : 0;

  return (
    <div className="rise-in">
      <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-rule pb-8">
        <h1 className="flex items-baseline gap-3 text-[36px] leading-[1.3] font-semibold tracking-[-0.01em] text-ink">
          <span className="font-mono text-[14px] font-normal tracking-[0.08em] text-accent">
            07
          </span>
          <T k="nav.friends" />
        </h1>
        {data && data.total > 0 && (
          <p className="font-mono text-xs tracking-[0.04em] text-ink-tertiary">
            {data.total} <T k="friends.count" />
          </p>
        )}
      </header>
      {!data || !data.items.length ? (
        <p className="mt-10 text-[15px] text-ink-tertiary">
          <T k={data ? "friends.empty" : "home.unavailable"} />
        </p>
      ) : (
        <ul className="grid gap-x-10 md:grid-cols-2 lg:grid-cols-3">
          {data.items.map(({ id, name, url, description, avatar }) => (
            <li key={id} className="min-w-0 border-b border-rule">
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex h-full items-start gap-4 py-8 focus-visible:outline-accent"
              >
                <FriendAvatar name={name} avatar={avatar} />
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <h2 className="flex justify-between gap-2 text-lg font-semibold text-ink transition-colors group-hover:text-accent">
                    {name}
                    <span
                      aria-hidden
                      className="font-normal text-accent transition-transform group-hover:translate-x-0.5"
                    >
                      ↗
                    </span>
                  </h2>
                  <p className="mt-1 font-mono text-xs text-ink-tertiary">
                    {new URL(url).host}
                  </p>
                  <p className="mt-3 text-[15px] leading-7 whitespace-pre-line text-ink-secondary">
                    {description}
                  </p>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
      {data && pages > 1 && (
        <Pagination page={data.page} pageCount={pages} basePath="/friends" />
      )}
    </div>
  );
}
