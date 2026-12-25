"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { SubscriptionFeed } from "@/lib/api/public";
import { useT } from "@/lib/preferences";

type Category = SubscriptionFeed["category"];
type Result = "sent" | "invalid" | "failed" | "limit";

async function subscribe(email: string, category: Category) {
  try {
    const response = await fetch("/api/v1/subscriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, category }),
    });
    if (response.status === 202) return { result: "sent" } as const;
    if (response.status === 400) return { result: "invalid" } as const;
    if (response.status === 429) {
      const seconds = Number(response.headers.get("Retry-After"));
      return {
        result: "limit",
        seconds: Number.isInteger(seconds) && seconds > 0 ? seconds : 60,
      } as const;
    }
  } catch {
    // A network failure and a temporary mail outage can both be retried.
  }
  return { result: "failed" } as const;
}

export function EmailForm({ feeds }: { feeds: SubscriptionFeed[] }) {
  const t = useT();
  const [selected, setSelected] = useState(() =>
    feeds.map((feed) => feed.category),
  );
  const [results, setResults] = useState<Partial<Record<Category, Result>>>({});
  const [pending, setPending] = useState(false);
  const [wait, setWait] = useState(0);
  const remaining = selected.filter((category) => results[category] !== "sent");
  const categoryName = (category: Category) =>
    t(category === "technical" ? "nav.posts" : "nav.works");

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || wait || !remaining.length) return;
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setPending(true);
    const responses = await Promise.all(
      remaining.map(async (category) => ({
        category,
        ...(await subscribe(email, category)),
      })),
    );
    const next = { ...results };
    let retryAfter = 0;
    for (const response of responses) {
      next[response.category] = response.result;
      if (response.result === "limit") {
        retryAfter = Math.max(retryAfter, response.seconds);
      }
    }
    setResults(next);
    setWait(retryAfter);
    setPending(false);
  }

  return (
    <form method="post" onSubmit={submit} className="mt-6" aria-busy={pending}>
      <fieldset disabled={pending} className="flex flex-wrap gap-x-8">
        <legend className="sr-only">{t("subscribe.categories")}</legend>
        {feeds.map(({ category }) => (
          <label key={category} className="flex min-h-10 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              disabled={results[category] === "sent"}
              checked={selected.includes(category)}
              onChange={(event) => {
                setSelected(
                  event.target.checked
                    ? [...selected, category]
                    : selected.filter((item) => item !== category),
                );
                setResults({ ...results, [category]: undefined });
              }}
            />
            {categoryName(category)}
          </label>
        ))}
      </fieldset>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
        <label className="min-w-0 flex-1 text-[14px] text-ink-secondary">
          {t("subscribe.address")}
          <input
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            minLength={3}
            maxLength={254}
            readOnly={pending}
            onChange={() => setResults({})}
            className="block h-11 w-full border-b border-rule bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-secondary focus:border-ink"
          />
        </label>
        <button
          type="submit"
          disabled={pending || wait > 0 || !remaining.length}
          className="min-h-11 cursor-pointer rounded-[4px] bg-ink px-5 py-2 font-medium text-paper transition-colors duration-[120ms] enabled:hover:bg-ink-secondary disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t(pending ? "subscribe.sending" : "subscribe.send")}
        </button>
      </div>
      <div role="status" className="mt-4 space-y-2 text-[14px]">
        {(["sent", "invalid", "failed"] as const).map((result) => {
          const labels = feeds
            .filter(({ category }) => results[category] === result)
            .map(({ category }) => categoryName(category));
          if (!labels.length) return null;
          return (
            <p key={result} className={result === "sent" ? "text-ink" : "text-accent"}>
              <strong className="mr-2 font-medium">{labels.join(" · ")}</strong>
              {t(`subscribe.${result}`)}
            </p>
          );
        })}
      </div>
      {wait > 0 && (
        <p className="mt-2 text-[14px] text-accent">
          {t("subscribe.limit").replace("{seconds}", String(wait))}
        </p>
      )}
    </form>
  );
}
