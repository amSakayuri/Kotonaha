"use client";
import Link from "next/link";

import { useEffect, useLayoutEffect, useState } from "react";
import { formatDate, groupDigits } from "@/lib/format";
import { AdminShell } from "../admin-shell";
import { AdminError, request } from "../api";
import controls from "../admin.module.css";
import {
  categories,
  statuses,
  errorMessage,
  readSubscriptions,
  type Query,
  type Result,
} from "./api";
import { SubscriptionDialog, type Action } from "./subscription-dialog";
import styles from "./subscriptions.module.css";

const initial: Query = {
  email: "",
  category: "",
  status: "",
  page: 1,
  limit: 20,
};
const time = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function Subscriptions({ blogName }: { blogName: string }) {
  // 清除隐藏路由的邮箱数据，返回页面时重新验证会话。
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((value) => value + 1), []);
  return <SubscriptionList key={generation} blogName={blogName} />;
}

function SubscriptionList({ blogName }: { blogName: string }) {
  const [username, setUsername] = useState("");
  const [query, setQuery] = useState(initial);
  const [email, setEmail] = useState("");
  const [data, setData] = useState<Result>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<Action>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      if (!username) {
        const { admin } = await request<{ admin: { username: string } }>(
          "auth/me",
          { signal },
        );
        if (!signal.aborted) setUsername(admin.username);
        return;
      }
      const result = await readSubscriptions(query, signal);
      if (signal.aborted) return;
      const lastPage = Math.max(1, Math.ceil(result.total / result.limit));
      if (query.page > lastPage) {
        setQuery({ ...query, page: lastPage });
        return;
      }
      setData(result);
    }
    load().catch((error) => {
      if (signal.aborted) return;
      if (error instanceof AdminError && error.status === 401) {
        window.location.replace("/admin/login?next=%2Fadmin%2Fsubscriptions");
        return;
      }
      setError(errorMessage(error, "read"));
    });
    return () => controller.abort();
  }, [username, query]);

  function load(patch: Partial<Query>, message = "") {
    setError("");
    setNotice(message);
    setData(undefined);
    setQuery({ ...query, ...patch });
  }
  function reset() {
    setEmail("");
    load({ ...initial, limit: query.limit });
  }
  const filtered = !!(query.status || query.category || query.email);
  const pages = data ? Math.min(10000, Math.ceil(data.total / data.limit)) : 0;
  const feedback = error ? (
    <div role="alert" className="py-16 text-center text-sm text-ink-secondary">
      <p>{error}</p>
      <button className={controls.action} onClick={() => load({})}>
        重试
      </button>
    </div>
  ) : (
    <p role="status" className="py-16 text-center text-sm text-ink-secondary">
      正在读取订阅名单…
    </p>
  );
  if (!username) return <main className="m-auto p-5">{feedback}</main>;

  return (
    <AdminShell blogName={blogName} username={username} section="subscriptions">
      <header className={controls.header}>
        <h1>订阅管理</h1>
        <div className="flex items-center gap-3 sm:gap-5">
          <Link href="/admin/deliveries" className={controls.action}>
            邮件投递
          </Link>
          <button
            className={controls.action}
            disabled={!data && !error}
            onClick={() => load({})}
          >
            刷新
          </button>
          <button
            className={controls.primary}
            aria-haspopup="dialog"
            onClick={() => setDialog({ type: "create" })}
          >
            新增订阅 <span aria-hidden>＋</span>
          </button>
        </div>
      </header>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-x-5 gap-y-4 border-b border-rule pb-4 sm:mt-10">
        <div className="flex gap-6" role="group" aria-label="确认状态">
          {(["", "confirmed", "pending"] as const).map((status) => (
            <button
              key={status}
              className={controls.tab}
              aria-pressed={query.status === status}
              onClick={() => load({ status, page: 1 })}
            >
              {status ? statuses[status] : "全部"}
            </button>
          ))}
        </div>
        <form
          role="search"
          className="flex w-full items-center gap-3 sm:w-auto sm:gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            const normalized = email.trim().toLowerCase();
            setEmail(normalized);
            load({ email: normalized, page: 1 });
          }}
        >
          <select
            aria-label="订阅分类"
            value={query.category}
            className={controls.input}
            onChange={(event) =>
              load({
                category: event.target.value as Query["category"],
                page: 1,
              })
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
            className={controls.input + " min-w-0 flex-1 sm:w-56"}
            type="email"
            aria-label="搜索邮箱"
            autoComplete="off"
            placeholder="输入完整邮箱"
            maxLength={254}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (!event.target.value && query.email)
                load({ email: "", page: 1 });
            }}
          />
          <button type="submit" className={controls.secondary}>
            查询
          </button>
        </form>
      </div>
      <div className="flex min-h-14 flex-wrap items-center gap-x-5 text-sm text-ink-secondary">
        {data && (
          <span>
            共{" "}
            <span className="font-mono text-ink">
              {groupDigits(data.total)}
            </span>{" "}
            条订阅
          </span>
        )}
        {query.email && <span className="wrap-anywhere">{query.email}</span>}
        {filtered && (
          <button className={controls.action} onClick={reset}>
            清除筛选
          </button>
        )}
        {notice && (
          <p role="status" className="ml-auto text-ink">
            {notice}
          </p>
        )}
      </div>
      {!data ? (
        feedback
      ) : !data.items.length ? (
        <p className="border-t border-rule py-20 text-center text-ink-secondary">
          {filtered ? "没有符合条件的订阅。" : "还没有邮件订阅。"}
        </p>
      ) : (
        <table className={controls.list + " " + styles.list}>
          <caption className="sr-only">
            邮件订阅名单，按邮箱和分类分别列出
          </caption>
          <thead>
            <tr>
              <th>邮箱地址</th>
              <th>分类</th>
              <th>状态</th>
              <th>确认时间（北京时间）</th>
              <th className="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item) => (
              <tr key={item.id}>
                <td className="wrap-anywhere">{item.email}</td>
                <td>{categories[item.category]}</td>
                <td className={item.status === "pending" ? "text-accent" : ""}>
                  {statuses[item.status]}
                </td>
                <td className="font-mono text-xs">
                  {item.confirmedAt ? (
                    <time dateTime={item.confirmedAt}>
                      {formatDate(item.confirmedAt)}{" "}
                      {time.format(new Date(item.confirmedAt))}
                    </time>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <div className="flex justify-end gap-3">
                    <button
                      className={controls.action}
                      aria-haspopup="dialog"
                      onClick={() => setDialog({ type: "edit", item })}
                    >
                      编辑
                    </button>
                    <button
                      className={controls.action}
                      aria-haspopup="dialog"
                      onClick={() => setDialog({ type: "delete", item })}
                    >
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data && data.total > 0 && (
        <nav
          aria-label="订阅分页"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <select
            aria-label="每页条数"
            className={controls.input}
            value={query.limit}
            onChange={(event) =>
              load({ limit: Number(event.target.value), page: 1 })
            }
          >
            {[20, 50, 100].map((value) => (
              <option value={value} key={value}>
                每页 {value} 条
              </option>
            ))}
          </select>
          <div className="flex items-center gap-3 sm:gap-5">
            <button
              className={controls.action}
              disabled={data.page <= 1}
              onClick={() => load({ page: data.page - 1 })}
            >
              上一页
            </button>
            <span className="font-mono text-xs">
              {data.page} / {pages}
            </span>
            <button
              className={controls.action}
              disabled={data.page >= pages}
              onClick={() => load({ page: data.page + 1 })}
            >
              下一页
            </button>
          </div>
        </nav>
      )}
      {dialog && (
        <SubscriptionDialog
          action={dialog}
          category={query.category || "technical"}
          email={query.email}
          onClose={() => setDialog(undefined)}
          onSaved={(message) => {
            setDialog(undefined);
            load(dialog.type === "create" ? { page: 1 } : {}, message);
          }}
        />
      )}
    </AdminShell>
  );
}
