"use client";

import { useEffect, useState } from "react";
import { groupDigits } from "@/lib/format";
import { useT } from "@/lib/preferences";

/*
 * Live reader statistics — GET /api/v1/home/stats (docs/api/reader-statistics.md).
 * Polls every 30s while the tab is visible; the response is never cached.
 */

type Stats = { onlineReaders: number; totalVisits: string };

const INTERVAL = 30_000;

export function ReaderStats() {
  const t = useT();
  const [stats, setStats] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let controller: AbortController | undefined;

    const load = async () => {
      controller?.abort();
      controller = new AbortController();
      try {
        const res = await fetch("/api/v1/home/stats", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        setStats((await res.json()) as Stats);
        setFailed(false);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setFailed(true);
      }
    };
    const start = () => {
      if (timer || document.visibilityState !== "visible") return;
      void load();
      timer = setInterval(load, INTERVAL);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () =>
      document.visibilityState === "visible" ? start() : stop();

    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  if (failed && !stats) {
    return (
      <p className="text-[15px] text-ink-tertiary">{t("home.unavailable")}</p>
    );
  }

  return (
    <dl
      className="flex flex-wrap gap-x-6 gap-y-2"
      aria-live="polite"
      aria-busy={!stats}
    >
      <div className="flex items-baseline gap-2">
        <dt
          className="flex items-center gap-2 font-ui-sm text-[13px] text-ink-secondary"
          title={t("home.onlineHint")}
        >
          <span
            aria-hidden
            className={`size-[6px] rounded-full bg-accent ${stats?.onlineReaders ? "breath" : "opacity-30"}`}
          />
          {t("home.online")}
        </dt>
        <dd className="font-mono text-[13px] leading-none tracking-[0.02em] text-ink tabular-nums">
          {stats ? groupDigits(stats.onlineReaders) : <Placeholder />}
        </dd>
      </div>
      <div className="flex items-baseline gap-2">
        <dt className="font-ui-sm text-[13px] text-ink-secondary">
          {t("home.totalVisits")}
        </dt>
        <dd className="font-mono text-[13px] leading-none tracking-[0.02em] text-ink tabular-nums">
          {stats ? groupDigits(stats.totalVisits) : <Placeholder />}
        </dd>
      </div>
    </dl>
  );
}

function Placeholder() {
  return <span className="breath text-ink-tertiary">—</span>;
}
