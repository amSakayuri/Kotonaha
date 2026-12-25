"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FriendAvatar } from "@/components/site/friend-avatar";
import type { FriendLink } from "@/lib/api/public";
import { AdminShell } from "../admin-shell";
import styles from "../admin.module.css";
import { AdminError, request, write } from "../api";
import { validUrl } from "../projects/api";
import { readFriends } from "./api";

type Action =
  | { type: "create"; item?: never }
  | { type: "edit" | "delete"; item: FriendLink };

function message(error: unknown) {
  if (error instanceof AdminError) {
    switch (error.status) {
      case 400:
        return "请检查名称、简介和链接格式。";
      case 401:
        return "登录已过期，请重新登录。";
      case 403:
        return "当前账号或请求来源无权操作。";
      case 404:
        return "友链不存在，请刷新列表。";
    }
  }
  return "请求未完成，请检查网络后刷新列表。";
}

export function Friends({ blogName }: { blogName: string }) {
  const [username, setUsername] = useState("");
  const [items, setItems] = useState<FriendLink[]>();
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<Action>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const { admin } = await request<{ admin: { username: string } }>(
        "auth/me",
        { signal },
      );
      if (signal.aborted) return;
      setUsername(admin.username);
      const links = await readFriends(signal);
      if (!signal.aborted) setItems(links);
    }
    load().catch((e) => {
      if (signal.aborted) return;
      if (e instanceof AdminError && e.status === 401) {
        window.location.replace("/admin/login?next=%2Fadmin%2Ffriends");
        return;
      }
      setError(message(e));
    });
    return () => controller.abort();
  }, [revision]);

  function refresh(result = "") {
    setNotice(result);
    setError("");
    setItems(undefined);
    setRevision((n) => n + 1);
  }

  const feedback = (
    <div className="py-16 text-center text-sm text-ink-secondary">
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button className={styles.action} onClick={() => refresh()}>
            重试
          </button>
        </>
      ) : (
        <p role="status">正在读取友链…</p>
      )}
    </div>
  );
  if (!username) return <main className="m-auto p-5">{feedback}</main>;

  const query = search.trim().toLowerCase();
  const matches =
    items?.filter(({ name, description, url }) =>
      [name, description, url].some((value) =>
        value.toLowerCase().includes(query),
      ),
    ) ?? [];
  const pages = Math.ceil(matches.length / 10);
  const current = Math.min(page, pages || 1);

  return (
    <AdminShell blogName={blogName} username={username} section="friends">
      <header className={styles.header}>
        <h1>友链管理</h1>
        <div className="flex items-center gap-4">
          <button
            className={styles.action}
            disabled={!items && !error}
            onClick={() => refresh()}
          >
            刷新
          </button>
          <button
            className={styles.primary}
            aria-haspopup="dialog"
            onClick={() => setAction({ type: "create" })}
          >
            新增友链 <span aria-hidden>＋</span>
          </button>
        </div>
      </header>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
        <input
          type="search"
          aria-label="搜索友链"
          placeholder="搜索名称、简介或网址"
          className={styles.input + " w-full sm:w-72"}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <div className="flex items-center gap-5 text-sm text-ink-secondary">
          {items && (
            <span>
              {query ? "匹配" : "共"} {matches.length} 条友链
            </span>
          )}
          <a
            className={styles.action}
            href="/friends"
            target="_blank"
            rel="noopener noreferrer"
          >
            查看前台 ↗
          </a>
        </div>
      </div>
      {notice && (
        <p className="mt-4 text-sm text-accent" role="status">
          {notice}
        </p>
      )}
      {!items ? (
        feedback
      ) : !matches.length ? (
        <p className="py-16 text-center text-sm text-ink-secondary">
          {query ? "没有匹配的友链。" : "暂无友链"}
        </p>
      ) : (
        <ul>
          {matches.slice((current - 1) * 10, current * 10).map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-4 border-b border-rule py-6"
            >
              <FriendAvatar {...item} />
              <div className="min-w-0 flex-1 wrap-anywhere">
                <h2 className="text-lg font-semibold">{item.name}</h2>
                <p className="mt-1 line-clamp-2 text-sm text-ink-secondary">
                  {item.description}
                </p>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 block truncate font-mono text-xs text-ink-secondary hover:text-accent"
                >
                  ↗ {item.url}
                </a>
              </div>
              <div className="flex flex-col gap-x-3 md:flex-row">
                <button
                  className={styles.action}
                  onClick={() => setAction({ type: "edit", item })}
                >
                  编辑
                </button>
                <button
                  className={styles.action}
                  onClick={() => setAction({ type: "delete", item })}
                >
                  删除
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav
          aria-label="友链分页"
          className="mt-6 flex items-center justify-end gap-5 text-sm"
        >
          <button
            className={styles.action}
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            上一页
          </button>
          {current} / {pages}
          <button
            className={styles.action}
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            下一页
          </button>
        </nav>
      )}
      {action && (
        <FriendDialog
          action={action}
          close={(result) => {
            setAction(undefined);
            if (!result) return;
            if (action.type === "create") {
              setPage(1);
              setSearch("");
            }
            refresh(result);
          }}
        />
      )}
    </AdminShell>
  );
}

function FriendDialog({
  action,
  close,
}: {
  action: Action;
  close: (result?: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const item = action.item;
  const [avatar, setAvatar] = useState(item?.avatar ?? "");
  const removing = action.type === "delete";
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const field = (key: string) => String(form.get(key) ?? "").trim();
    setBusy(true);
    setError("");
    try {
      if (action.type === "delete") {
        const response = await fetch(
          "/api/v1/admin/friends/" + encodeURIComponent(action.item.id),
          {
            method: "DELETE",
            signal: AbortSignal.timeout(20000),
          },
        );
        if (response.status !== 204) throw new AdminError(response.status);
        close("友链已删除。");
        return;
      }
      const data = {
        name: field("name"),
        description: field("description"),
        avatar: field("avatar"),
        url: field("url"),
      };
      if (!data.name || !data.description)
        return setError("名称和简介不能为空。");
      if (data.url.startsWith("/") || !validUrl(data.url, true))
        return setError("请输入完整的 HTTP 或 HTTPS 网址。");
      if (!validUrl(data.avatar))
        return setError("头像请使用 HTTPS 地址或以 / 开头的站内路径。");
      if (item)
        await write("friends/" + encodeURIComponent(item.id), "PUT", data);
      else await write("friends", "POST", data);
      close(item ? "友链已更新。" : "友链已创建。");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="friend-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <h2 id="friend-title">
          {removing ? "删除友链" : item ? "编辑友链" : "新增友链"}
        </h2>
        <fieldset disabled={busy} className="mt-6 grid min-w-0 gap-4">
          {removing ? (
            <p className="text-sm leading-7 wrap-anywhere">
              确定永久删除「{action.item.name}」吗？删除后无法恢复。
            </p>
          ) : (
            <>
              <label className={styles.field}>
                名称
                <input
                  className={styles.input}
                  required
                  name="name"
                  maxLength={120}
                  defaultValue={item?.name}
                />
              </label>
              <label className={styles.field}>
                网址
                <input
                  className={styles.input}
                  required
                  type="url"
                  name="url"
                  maxLength={2048}
                  placeholder="https://example.com"
                  defaultValue={item?.url}
                />
              </label>
              <label className={styles.field}>
                简介
                <textarea
                  className={styles.input + " resize-y"}
                  required
                  name="description"
                  rows={3}
                  maxLength={500}
                  defaultValue={item?.description}
                />
              </label>
              <label className={styles.field}>
                头像
                <span className="flex items-center gap-3">
                  <input
                    className={styles.input}
                    required
                    name="avatar"
                    maxLength={2048}
                    placeholder="资源库路径或 HTTPS 图片地址"
                    defaultValue={item?.avatar}
                    onBlur={(e) => setAvatar(e.target.value.trim())}
                  />
                  {validUrl(avatar) && (
                    <FriendAvatar name={item?.name ?? "?"} avatar={avatar} />
                  )}
                </span>
              </label>
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-accent">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-4">
            <button
              type="button"
              className={styles.action}
              onClick={() => close()}
            >
              取消
            </button>
            <button
              type="submit"
              className={
                styles.primary + (removing ? " " + styles.destructive : "")
              }
            >
              {busy
                ? "处理中…"
                : removing
                  ? "确认删除"
                  : item
                    ? "保存更改"
                    : "创建友链"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
