import type { Metadata } from "next";
import { Suspense } from "react";
import { FeedIcon } from "@/components/site/icons";
import { T } from "@/components/site/t";
import { getSubscriptions } from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";
import { EmailForm } from "./email-form";
import { FeedRow } from "./feed-row";

export const metadata: Metadata = { title: "订阅" };

export default function SubscribePage({
  searchParams,
}: PageProps<"/subscribe">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-12 pb-32 sm:px-8 sm:pt-16 lg:pt-24">
      <div className="rise-in grid gap-y-10 lg:grid-cols-12 lg:gap-x-8">
        <h1 className="flex items-baseline gap-3 self-start text-[36px] leading-[1.3] font-semibold tracking-[-0.01em] lg:col-span-3">
          <FeedIcon className="size-5 text-accent" />
          <T k="action.subscribe" />
        </h1>
        <div className="min-w-0 lg:col-span-8">
          <Suspense fallback={<div className="breath mt-6 h-px bg-rule" />}>
            <Subscriptions searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function Subscriptions({
  searchParams,
}: {
  searchParams: PageProps<"/subscribe">["searchParams"];
}) {
  const lang = await resolveContentLang((await searchParams).lang);
  const data = await getSubscriptions(lang);
  if (!data) {
    return (
      <p className="text-ink-secondary">
        <T k="home.unavailable" />{" "}
        <a
          className="inline-flex min-h-10 items-center text-accent underline underline-offset-4"
          href={`?lang=${lang}`}
        >
          <T k="subscribe.retry" />
        </a>
      </p>
    );
  }

  return (
    <>
      <section>
        <h2 className="font-prose text-[26px] font-bold">
          <T k="subscribe.rss" />
        </h2>
        <p className="mt-2 text-ink-secondary">
          <T k="subscribe.rssHint" />
        </p>
        <ul className="mt-6 divide-y divide-rule border-y border-rule">
          <FeedRow key={data.allRssUrl} url={data.allRssUrl} />
          {data.categories.map((feed) => (
            <FeedRow key={feed.rssUrl} url={feed.rssUrl} feed={feed} />
          ))}
        </ul>
      </section>
      <section className="mt-12 sm:mt-16">
        <h2 className="font-prose text-[26px] font-bold">
          <T k="subscribe.email" />
        </h2>
        <p className="mt-2 text-ink-secondary">
          <T
            k={data.emailEnabled ? "subscribe.emailHint" : "subscribe.closed"}
          />
        </p>
        {data.emailEnabled && <EmailForm feeds={data.categories} />}
      </section>
    </>
  );
}
