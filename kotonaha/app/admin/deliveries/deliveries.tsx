"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useState } from "react";
import { AdminShell } from "../admin-shell";
import { AdminError, request } from "../api";
import { categories } from "../subscriptions/api";
import { languages } from "../posts/api";
import styles from "../admin.module.css";
import { MailTools } from "./mail-tools";
import {
  list,
  failureReason,
  message,
  redirectExpired,
  retry,
  statuses,
  time,
  type Delivery,
  type Query,
  type Result,
} from "./api";

const initial: Query = {
  page: 1,
  limit: 20,
  status: "",
  category: "",
  email: "",
};
const filters = ["", "pending", "sent", "failed"] as const;
const maxPage = 10000;
export function Deliveries({ blogName }: { blogName: string }) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((v) => v + 1), []);
  return <Workspace key={generation} blogName={blogName} />;
}

function Workspace({ blogName }: { blogName: string }) {
  const [username, setUsername] = useState("");
  const [data, setData] = useState<Result>();
  const [query, setQuery] = useState(initial);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    async function load() {
      if (!username) {
        const { admin } = await request<{ admin: { username: string } }>(
          "auth/me",
          { signal },
        );
        if (!signal.aborted) setUsername(admin.username);
        return;
      }
      const result = await list(query, signal);
      if (signal.aborted) return;
      const last = Math.max(1, Math.ceil(result.total / result.limit));
      if (query.page > last) {
        setQuery({ ...query, page: last });
        return;
      }
      setData(result);
      if (result.counts.pending) timer = window.setTimeout(poll, 15000);
    }
    function poll() {
      if (document.hidden) {
        timer = window.setTimeout(poll, 15000);
        return;
      }
      void load().catch(handlePollError);
    }
    function handleError(e: unknown) {
      if (signal.aborted || redirectExpired(e)) return;
      setData(undefined);
      setError(message(e));
    }
    function handlePollError(e: unknown) {
      if (signal.aborted || redirectExpired(e)) return;
      timer = window.setTimeout(poll, 15000);
    }
    void load().catch(handleError);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, username]);

  function change(patch: Partial<Query>, info = "") {
    setQuery({ ...query, ...patch });
    setData(undefined);
    setNotice(info);
    setError("");
    setIssue("");
  }
  async function requeue(item: Delivery) {
    if (busy || item.status !== "failed") return;
    if (
      !window.confirm(
        "将「" +
          (item.title || (item.language === "en" ? "Short" : "即时")) +
          "」的通知重新加入队列？收件人为 " +
          item.email +
          "。",
      )
    )
      return;
    setBusy(true);
    setIssue("");
    setNotice("");
    try {
      await retry(item);
      change({}, "通知已重新加入待发送队列。");
    } catch (e) {
      if (e instanceof AdminError && (e.status === 409 || e.status === 404)) {
        change(
          {},
          e.status === 409
            ? "投递状态已改变，未重复加入队列。"
            : "该投递记录已移除。",
        );
      } else if (!redirectExpired(e)) setIssue(message(e));
    } finally {
      setBusy(false);
    }
  }
  const feedback = (
    <div className="py-14 text-center text-sm text-ink-secondary">
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button className={styles.action} onClick={() => change({})}>
            重试
          </button>
        </>
      ) : (
        <p role="status">正在读取…</p>
      )}
    </div>
  );
  if (!username) return <main className="m-auto p-5">{feedback}</main>;
  const total = data
    ? data.counts.pending + data.counts.sent + data.counts.failed
    : 0;
  const pages = data ? Math.min(maxPage, Math.ceil(data.total / data.limit)) : 0;
  const filtered = !!(query.email || query.status || query.category);
  return (
    <AdminShell
      section="deliveries"
      username={username}
      blogName={blogName}
      canLeave={() => !busy}
    >
      <header className={styles.header}>
        <h1>邮件投递</h1>
        <div className="flex items-center gap-4">
          <Link className={styles.action} href="/admin/subscriptions">
            订阅管理
          </Link>
          <button
            className={styles.secondary}
            disabled={busy || (!data && !error)}
            onClick={() => change({})}
          >
            刷新记录
          </button>
        </div>
      </header>
      <MailTools blogName={blogName} />
      <h2 className="mt-9 text-xl font-semibold">文章通知</h2>
      <p className="mt-2 text-sm leading-6 text-ink-secondary">
        已发送表示邮件服务器已接收。时间均为北京时间。
        {!!data?.counts.pending && " 有待发送邮件时，每 15 秒刷新一次。"}
      </p>
      <fieldset disabled={busy || !!error} className="min-w-0">
        <div
          role="group"
          aria-label="投递状态"
          className="my-5 grid grid-cols-2 gap-x-4 sm:grid-cols-4 sm:gap-x-7"
        >
          {filters.map((key) => (
            <button
              key={key}
              aria-pressed={query.status === key}
              className="flex min-h-20 cursor-pointer flex-col items-start justify-center gap-1 border-b border-rule text-sm text-ink-secondary hover:text-ink disabled:cursor-default aria-pressed:border-accent aria-pressed:text-accent"
              onClick={() => change({ status: key, page: 1 })}
            >
              {key ? statuses[key] : "全部"}
              <span className="font-mono text-2xl tabular-nums">
                {data
                  ? (key ? data.counts[key] : total).toLocaleString("zh-CN")
                  : "—"}
              </span>
            </button>
          ))}
        </div>
        <form
          className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule pb-4"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            change({ email: email.trim(), page: 1 });
          }}
        >
          <select
            aria-label="订阅分类"
            className={styles.input}
            value={query.category}
            onChange={(e) =>
              change({ category: e.target.value as Query["category"], page: 1 })
            }
          >
            <option value="">全部分类</option>
            {Object.entries(categories).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <input
            aria-label="搜索收件邮箱"
            placeholder="搜索收件邮箱"
            type="search"
            maxLength={254}
            value={email}
            className={styles.input + " min-w-0 flex-1 sm:max-w-xs"}
            onChange={(e) => {
              setEmail(e.target.value);
              if (!e.target.value && query.email)
                change({ email: "", page: 1 });
            }}
          />
          <button className={styles.action}>搜索</button>
          {filtered && (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                setEmail("");
                change(initial);
              }}
            >
              清除筛选
            </button>
          )}
        </form>
      </fieldset>
      {notice && (
        <p className="mt-4 text-sm text-accent" role="status">
          {notice}
        </p>
      )}
      {issue && (
        <p className="mt-4 text-sm text-accent" role="alert">
          {issue}
        </p>
      )}
      {!data ? (
        feedback
      ) : !data.items.length ? (
        <p className="py-14 text-center text-sm text-ink-secondary">
          {filtered ? "没有匹配的投递记录。" : "暂无文章通知记录。"}
        </p>
      ) : (
        <>
          <ul>
            {data.items.map((item) => (
              <li
                key={item.articleId + ":" + item.subscriberId}
                className="grid items-center gap-3 border-b border-rule py-5 sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_14rem_6rem]"
              >
                <div className="min-w-0">
                  <Link
                    className="block truncate font-medium hover:text-accent"
                    href={"/admin/posts/" + item.articleId}
                  >
                    {item.title || (item.language === "en" ? "Short" : "即时")}
                  </Link>
                  <p className="mt-1 text-sm wrap-anywhere text-ink-secondary">
                    {item.email}
                  </p>
                  <p className="mt-1 text-xs text-ink-tertiary">
                    {categories[item.category]} · {languages[item.language]} ·
                    已尝试 {item.attempts} 次
                  </p>
                </div>
                <div className="text-sm leading-6">
                  <p
                    className={
                      item.status === "failed"
                        ? "text-accent"
                        : "text-ink-secondary"
                    }
                  >
                    {statuses[item.status]}
                  </p>
                  {item.status === "sent" && item.sentAt && (
                    <time
                      className="text-xs text-ink-secondary"
                      dateTime={item.sentAt}
                    >
                      {time(item.sentAt)}
                    </time>
                  )}
                  {item.status === "pending" && item.nextAttemptAt && (
                    <p className="text-xs text-ink-secondary">
                      可再次领取时间{" "}
                      <time dateTime={item.nextAttemptAt}>
                        {time(item.nextAttemptAt)}
                      </time>
                    </p>
                  )}
                </div>
                {item.status === "failed" && (
                  <button
                    className={
                      styles.secondary +
                      " justify-self-start lg:justify-self-end"
                    }
                    disabled={busy}
                    onClick={() => requeue(item)}
                  >
                    重试投递
                  </button>
                )}
                {item.status !== "sent" &&
                  (item.lastError || item.status === "failed") && (
                    <p className="text-sm leading-6 wrap-anywhere text-accent sm:col-span-full">
                      {item.lastError
                        ? "上次失败原因：" + failureReason(item.lastError)
                        : "未记录失败原因。"}
                    </p>
                  )}
              </li>
            ))}
          </ul>
          <nav
            className="mt-5 flex flex-wrap items-center justify-end gap-4 text-sm text-ink-secondary"
            aria-label="投递记录分页"
          >
            <span className="mr-auto">共 {data.total} 条</span>
            <select
              aria-label="每页数量"
              className={styles.input}
              value={query.limit}
              disabled={busy}
              onChange={(e) =>
                change({ limit: Number(e.target.value), page: 1 })
              }
            >
              {[10, 20, 50].map((n) => (
                <option key={n} value={n}>
                  每页 {n} 条
                </option>
              ))}
            </select>
            {pages > 1 && (
              <>
                <button
                  className={styles.action}
                  disabled={busy || query.page === 1}
                  onClick={() => change({ page: query.page - 1 })}
                >
                  上一页
                </button>
                {query.page} / {pages}
                <button
                  className={styles.action}
                  disabled={busy || query.page >= pages}
                  onClick={() => change({ page: query.page + 1 })}
                >
                  下一页
                </button>
              </>
            )}
          </nav>
        </>
      )}
    </AdminShell>
  );
}
