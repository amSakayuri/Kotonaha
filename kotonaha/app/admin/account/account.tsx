"use client";

import { useLayoutEffect, useState } from "react";
import type { NumberedPage } from "@/lib/api/public";
import { AdminShell } from "../admin-shell";
import { AdminError } from "../api";
import styles from "../admin.module.css";
import {
  deviceName,
  failure,
  loginUrl,
  time,
  updateAccount,
  useAccountData,
  type Device,
  type Session,
  type Login,
  type Profile,
} from "./api";
import { Password } from "./password";

const tabs = ["登录设备", "登录记录", "修改密码"] as const;

export function Account({ blogName }: { blogName: string }) {
  const [generation, setGeneration] = useState(0);
  // 离开缓存路由后重新验证身份，并销毁密码输入框。
  useLayoutEffect(() => () => setGeneration((n) => n + 1), []);
  return <AccountPage key={generation} blogName={blogName} />;
}

function Feedback({ error, refresh }: { error: string; refresh: () => void }) {
  return (
    <div className="py-12 text-center text-sm text-ink-secondary">
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button className={styles.action} onClick={refresh}>
            重试
          </button>
        </>
      ) : (
        <p role="status">正在读取…</p>
      )}
    </div>
  );
}

function AccountPage({ blogName }: { blogName: string }) {
  const { data, error, refresh } = useAccountData<Profile>("me", "读取账户");
  const [tab, setTab] = useState<(typeof tabs)[number]>("登录设备");
  const [busy, setBusy] = useState(false);
  const [ended, setEnded] = useState("");
  if (ended)
    return (
      <main className="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 className="text-2xl font-semibold">账户设置</h1>
        <p className="my-6 text-ink-secondary" role="status">
          {ended}
        </p>
        <a href={loginUrl} className={styles.primary}>
          重新登录
        </a>
      </main>
    );
  if (!data)
    return (
      <main className="m-auto p-6">
        <Feedback error={error} refresh={refresh} />
      </main>
    );
  const { admin, expiresAt } = data;
  return (
    <AdminShell
      section="account"
      username={admin.username}
      blogName={blogName}
      canLeave={() => !busy}
    >
      <header className={styles.header}>
        <h1>账户设置</h1>
      </header>
      <section
        className="my-8 flex flex-wrap items-center justify-between gap-5 border-y border-rule py-6"
        aria-label="当前管理员"
      >
        <div className="flex min-w-0 items-center gap-4">
          <span
            aria-hidden
            className="grid size-12 shrink-0 place-items-center rounded-full border border-rule bg-paper-sunken font-mono text-xl text-accent"
          >
            {admin.username.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-semibold wrap-anywhere">
              {admin.username}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">管理员</p>
          </div>
        </div>
        <dl className="min-w-0 text-sm leading-7 text-ink-secondary">
          <div className="flex flex-wrap justify-between gap-x-5">
            <dt>账户 ID</dt>
            <dd className="font-mono text-xs leading-7 wrap-anywhere">
              {admin.id}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-5">
            <dt>当前浏览器</dt>
            <dd>{deviceName(navigator.userAgent)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-5">
            <dt>当前登录有效期至</dt>
            <dd>
              <time dateTime={expiresAt}>{time(expiresAt)}</time>（北京时间）
            </dd>
          </div>
        </dl>
      </section>
      <div
        className="flex flex-wrap gap-x-6 border-b border-rule sm:gap-x-8"
        role="group"
        aria-label="账户设置分类"
      >
        {tabs.map((value) => (
          <button
            type="button"
            key={value}
            className={styles.tab}
            disabled={busy}
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
          >
            {value}
          </button>
        ))}
      </div>
      {tab === "登录设备" && <Sessions busy={busy} setBusy={setBusy} />}
      {tab === "登录记录" && <History />}
      {tab === "修改密码" && (
        <Password
          username={admin.username}
          busy={busy}
          setBusy={setBusy}
          onEnd={setEnded}
        />
      )}
    </AdminShell>
  );
}

function DeviceInfo({ device }: { device: Device }) {
  return (
    <div className="min-w-0">
      <p
        className="font-medium wrap-anywhere"
        title={device.userAgent ?? undefined}
      >
        {deviceName(device.userAgent)}
      </p>
      <p className="mt-1 font-mono text-xs wrap-anywhere text-ink-secondary">
        {device.ipAddress || "IP 未记录"}
      </p>
    </div>
  );
}
function Sessions({
  busy,
  setBusy,
}: {
  busy: boolean;
  setBusy: (value: boolean) => void;
}) {
  const { data, error, refresh } = useAccountData<{ items: Session[] }>(
    "sessions",
    "登录设备",
  );
  const [notice, setNotice] = useState("");
  const [issue, setIssue] = useState("");
  const others = data?.items.filter((item) => !item.current) ?? [];
  async function revoke(session?: Session) {
    if (busy || session?.current) return;
    const target = session
      ? deviceName(session.userAgent) +
        "（" +
        (session.ipAddress || time(session.createdAt)) +
        "）"
      : "其他所有设备";
    if (!window.confirm("确定让" + target + "退出登录吗？当前会话会保留。"))
      return;
    setBusy(true);
    setNotice("");
    setIssue("");
    try {
      await updateAccount(
        session
          ? "sessions/" + encodeURIComponent(session.id)
          : "sessions/revoke-others",
        session ? "DELETE" : "POST",
      );
      setNotice(session ? "已注销指定会话。" : "已注销其他所有会话。");
      refresh();
    } catch (e) {
      if (e instanceof AdminError && e.status === 401)
        window.location.replace(loginUrl);
      else
        setIssue(
          e instanceof AdminError && e.status === 404
            ? "该会话已经失效，请刷新设备列表。"
            : failure(e, "注销会话"),
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-7">
      <div className={styles.header}>
        <h2 className="text-xl font-semibold">登录设备</h2>
        <div className="flex flex-wrap items-center gap-4">
          <button
            className={styles.action}
            disabled={busy || (!data && !error)}
            onClick={() => {
              setNotice("");
              setIssue("");
              refresh();
            }}
          >
            刷新
          </button>
          {others.length > 0 && (
            <button
              className={styles.secondary}
              disabled={busy}
              onClick={() => revoke()}
            >
              退出其他所有设备
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 text-sm leading-6 text-ink-secondary">
        每条记录代表一次有效登录，同一设备可能有多个会话。时间均为北京时间。
      </p>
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
        <Feedback error={error} refresh={refresh} />
      ) : (
        <>
          <ul className="mt-3">
            {[...data.items]
              .sort((a, b) => Number(b.current) - Number(a.current))
              .map((item) => (
                <li
                  className="grid gap-3 border-b border-rule py-5 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-7"
                  key={item.id}
                >
                  <DeviceInfo device={item} />
                  <div className="text-xs leading-6 text-ink-secondary">
                    <p>登录于 {time(item.createdAt)}</p>
                    <p>到期于 {time(item.expiresAt)}</p>
                  </div>
                  <div className="w-20 text-sm sm:text-right">
                    {item.current ? (
                      <span className="text-accent">当前会话</span>
                    ) : (
                      <button
                        className={styles.action}
                        disabled={busy}
                        onClick={() => revoke(item)}
                      >
                        退出登录
                      </button>
                    )}
                  </div>
                </li>
              ))}
          </ul>
          {!others.length && (
            <p className="mt-5 text-sm text-ink-secondary">
              没有其他登录设备。
            </p>
          )}
        </>
      )}
    </section>
  );
}

function History() {
  const [page, setPage] = useState(1);
  return (
    <section className="mt-7">
      <h2 className="text-xl font-semibold">登录记录</h2>
      <p className="mt-2 text-sm text-ink-secondary">
        保留最近 500 条登录记录，按时间倒序排列，时间均为北京时间。
      </p>
      <HistoryPage key={page} page={page} setPage={setPage} />
    </section>
  );
}

function HistoryPage({
  page,
  setPage,
}: {
  page: number;
  setPage: (value: number) => void;
}) {
  const { data, error, refresh } = useAccountData<NumberedPage<Login>>(
    "login-history?page=" + page + "&limit=10",
    "登录记录",
  );
  if (!data) return <Feedback error={error} refresh={refresh} />;
  const pages = Math.ceil(data.total / data.limit);
  return (
    <>
      <div className="mt-4 flex items-center justify-between text-sm text-ink-secondary">
        <span>共 {data.total} 条</span>
        <button className={styles.action} onClick={refresh}>
          刷新记录
        </button>
      </div>
      {data.items.length === 0 && (
        <p className="py-12 text-center text-sm text-ink-secondary">
          暂无登录记录。
        </p>
      )}
      <ul className="mt-3">
        {data.items.map((item) => (
          <li
            key={item.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-b border-rule py-5 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
          >
            <DeviceInfo device={item} />
            <time
              className="row-start-2 text-xs text-ink-secondary sm:row-auto"
              dateTime={item.createdAt}
            >
              {time(item.createdAt)}
            </time>
            <span
              className={
                "text-sm " +
                (item.success ? "text-ink-secondary" : "text-accent")
              }
            >
              {item.success ? "登录成功" : "登录失败"}
            </span>
          </li>
        ))}
      </ul>
      {(pages > 1 || page > 1) && (
        <nav
          aria-label="登录记录分页"
          className="mt-5 flex items-center justify-end gap-4 text-sm"
        >
          <button
            className={styles.action}
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            上一页
          </button>
          {page} / {Math.max(page, pages)}
          <button
            className={styles.action}
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </button>
        </nav>
      )}
    </>
  );
}
