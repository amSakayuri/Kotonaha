"use client";

import { useEffect, useRef, useState } from "react";
import { groupDigits } from "@/lib/format";
import { AdminShell } from "./admin-shell";
import { OnlineTrend } from "./online-trend";
import { clock, POLL_MS, readStats, type Stats } from "./traffic";

type Snapshot = { stats: Stats; updatedAt: number };

export function Dashboard({ blogName }: { blogName: string }) {
  const [username, setUsername] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [refreshId, setRefreshId] = useState(0);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(true);
  const reload = useRef<() => void>(undefined);

  function refresh() {
    setPending(true);
    reload.current?.();
  }

  useEffect(() => {
    let controller: AbortController | undefined;
    let timer: number | undefined;

    async function load() {
      controller = new AbortController();
      const { signal } = controller;
      const requestSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(12_000),
      ]);
      try {
        const session = await fetch("/api/v1/admin/auth/me", {
          cache: "no-store",
          signal: requestSignal,
        });
        if (signal.aborted) return;
        if (session.status === 401) {
          setUsername("");
          window.location.replace("/admin/login");
          return;
        }
        if (!session.ok) throw new Error(String(session.status));
        const { admin } = await session.json();
        if (signal.aborted) return;
        setUsername(admin.username);
        // 校验会话后并行更新指标与趋势，切换时间范围只重新请求趋势。
        setRefreshId((id) => id + 1);

        const stats = await readStats(requestSignal);
        if (signal.aborted) return;
        setSnapshot({ stats, updatedAt: Date.now() });
        setFailed(false);
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) setPending(false);
      }
    }

    function stop() {
      controller?.abort();
      window.clearInterval(timer);
    }
    function syncVisibility() {
      stop();
      if (document.visibilityState !== "visible") return;
      void load();
      timer = window.setInterval(load, POLL_MS);
    }
    reload.current = syncVisibility;
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      stop();
      reload.current = undefined;
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  if (!username) {
    return (
      <main
        className="relative z-10 m-auto p-6 text-center text-ink-secondary"
        role="status"
      >
        {failed && !pending ? (
          <>
            <p>无法验证登录状态，请检查网络后重试。</p>
            <button
              className="mt-4 min-h-10 cursor-pointer px-4 text-accent"
              onClick={refresh}
            >
              重新连接
            </button>
          </>
        ) : (
          "正在验证登录状态…"
        )}
      </main>
    );
  }

  const stats = snapshot?.stats;
  return (
    <AdminShell blogName={blogName} username={username}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] leading-tight font-semibold sm:text-[32px]">
          访客概览
        </h1>
        <div className="flex items-center gap-3 font-ui-sm text-[13px] text-ink-secondary sm:gap-5">
          {snapshot && (
            <span>
              <span className="hidden sm:inline">更新于 </span>
              <time className="font-mono">
                {clock(snapshot.updatedAt, true)}
              </time>
            </span>
          )}
          <button
            onClick={refresh}
            disabled={pending}
            className="min-h-10 cursor-pointer rounded-[4px] border border-rule px-4 text-sm text-ink hover:border-ink disabled:opacity-50"
          >
            {pending ? "刷新中" : "刷新"}
          </button>
        </div>
      </header>
      {failed && (
        <p role="alert" className="mt-5 text-sm text-accent">
          {snapshot
            ? "访客指标更新失败，当前显示上次成功获取的数据。"
            : "暂时无法获取访客数据，请稍后刷新。"}
        </p>
      )}
      <dl className="my-7 grid grid-cols-2 gap-y-5 border-y border-rule py-6 sm:my-10 sm:grid-cols-3 sm:py-8">
        <Metric
          title="当前在线访客"
          count={stats?.onlineReaders}
          hint="近 90 秒内活跃的浏览器"
        />
        <Metric
          title="历史总访客"
          count={stats?.totalVisitors}
          hint="按浏览器去重"
        />
        <Metric
          title="累计访问次数"
          count={stats?.totalVisits}
          hint="间隔 30 分钟后再次访问另计"
        />
      </dl>
      <OnlineTrend refreshId={refreshId} />
    </AdminShell>
  );
}

function Metric({
  title,
  count,
  hint,
}: {
  title: string;
  count?: number | string;
  hint: string;
}) {
  return (
    <div className="min-w-0 border-rule even:border-l even:pl-5 last:col-span-2 sm:not-first:border-l sm:not-first:pl-6 sm:last:col-span-1 xl:not-first:pl-10">
      <dt className="text-sm text-ink-secondary">{title}</dt>
      <dd className="mt-2 font-mono text-[clamp(1.75rem,3.5vw,3rem)] leading-tight tracking-[-0.03em] wrap-anywhere">
        {count === undefined ? (
          <span className="text-ink-tertiary">—</span>
        ) : (
          groupDigits(count)
        )}
      </dd>
      <dd className="mt-2 font-ui-sm text-xs text-ink-tertiary">{hint}</dd>
    </div>
  );
}
