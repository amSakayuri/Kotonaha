"use client";

import { useEffect, useState } from "react";
import type { SubscriptionFeed } from "@/lib/api/public";
import { useT } from "@/lib/preferences";

export function FeedRow({
  url,
  feed,
}: {
  url: string;
  feed?: SubscriptionFeed;
}) {
  const t = useT();
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const label = !feed
    ? t("subscribe.all")
    : t(feed.category === "technical" ? "nav.posts" : "nav.works");
  const types = feed
    ? feed.articleTypes.map((type) => t(`type.${type}`))
    : [t("nav.posts"), t("nav.works")];
  const copyLabel = t(
    status === "copied" ? "subscribe.copied" : "subscribe.copy",
  );
  const origin = new URL(url).origin;

  useEffect(() => {
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-4 sm:py-5">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[18px] font-medium">{label}</span>
        <span className="text-[14px] text-ink-secondary">
          {types.join(" · ")}
        </span>
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={`${copyLabel} · ${label}`}
        className="min-h-10 cursor-pointer text-[14px] font-medium text-ink-secondary underline-offset-4 hover:text-accent hover:underline sm:row-span-2"
      >
        <span aria-live="polite">{copyLabel}</span>
      </button>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="col-span-2 -mt-1 -mb-4 w-fit max-w-full pt-1 pb-4 font-mono text-[13px] text-balance text-ink-secondary underline-offset-4 transition-colors duration-[120ms] [overflow-wrap:anywhere] hover:text-accent hover:underline sm:col-span-1"
      >
        {origin}
        <wbr />
        {url.slice(origin.length)}
      </a>
      {status === "manual" && (
        <label
          role="status"
          className="col-span-2 mt-4 text-[14px] text-accent"
        >
          {t("subscribe.manual")}
          <input
            readOnly
            value={url}
            onFocus={(event) => event.target.select()}
            className="mt-2 block h-10 w-full bg-paper-sunken px-2 font-mono text-[13px] text-ink"
          />
        </label>
      )}
    </li>
  );
}
