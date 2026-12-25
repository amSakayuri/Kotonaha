"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { AdminShell } from "../admin-shell";
import { AdminError, request } from "../api";
import styles from "../admin.module.css";
import { readProjects, errorMessage, validUrl, type RecordData } from "./api";
import { ProjectDialog, type Action } from "./project-dialog";
import { ProjectImage } from "./project-image";

const pageSize = 10;

export function Projects({ blogName }: { blogName: string }) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((value) => value + 1), []);
  return <ProjectList key={generation} blogName={blogName} />;
}

function ProjectList({ blogName }: { blogName: string }) {
  const [username, setUsername] = useState("");
  const [items, setItems] = useState<RecordData[]>();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<Action>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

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
      const projects = await readProjects(signal);
      if (!signal.aborted) setItems(projects);
    }
    load().catch((e) => {
      if (signal.aborted) return;
      if (e instanceof AdminError && e.status === 401) {
        window.location.replace("/admin/login?next=%2Fadmin%2Fprojects");
        return;
      }
      setError(errorMessage(e));
    });
    return () => controller.abort();
  }, [revision]);

  function refresh(message = "") {
    setNotice(message);
    setError("");
    setItems(undefined);
    setRevision((value) => value + 1);
  }

  const query = search.trim().toLowerCase();
  const matches =
    items?.filter((item) =>
      [
        item.nameZh,
        item.nameEn,
        item.description,
        item.descriptionEn,
        item.projectUrl,
      ].some((value) => value?.toLowerCase().includes(query)),
    ) ?? [];
  const pages = Math.ceil(matches.length / pageSize);
  const current = Math.min(page, pages || 1);
  const offset = (current - 1) * pageSize;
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
        <p role="status">正在读取项目…</p>
      )}
    </div>
  );
  if (!username) return <main className="m-auto p-5">{feedback}</main>;

  return (
    <AdminShell blogName={blogName} username={username} section="projects">
      <header className={styles.header}>
        <h1>项目管理</h1>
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
            onClick={() => setDialog({ type: "create" })}
          >
            新增项目 <span aria-hidden>＋</span>
          </button>
        </div>
      </header>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4 sm:mt-10">
        <input
          type="search"
          aria-label="搜索项目"
          placeholder="搜索项目名称、简介或链接"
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
              {query ? "匹配" : "共"} {matches.length} 个项目
            </span>
          )}
          <a
            className={styles.action}
            href="/projects"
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
        <div className="py-16 text-center text-sm text-ink-secondary">
          {query ? (
            <>
              <p>没有匹配的项目。</p>
              <button
                className={styles.action}
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
              >
                清空搜索
              </button>
            </>
          ) : (
            "暂无项目"
          )}
        </div>
      ) : (
        <ul>
          {matches.slice(offset, offset + pageSize).map((item) => (
            <li
              key={item.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-b border-rule py-6 sm:grid-cols-[9rem_minmax(0,1fr)_auto]"
            >
              <div className="col-span-2 aspect-[16/10] overflow-hidden rounded border border-rule bg-paper-sunken sm:col-span-1">
                <ProjectImage
                  src={item.coverImageUrl}
                  alt="项目封面"
                  className="size-full object-cover"
                />
              </div>
              <div className="min-w-0 wrap-anywhere">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <ProjectImage
                    src={item.logoUrl}
                    className="size-7 shrink-0 rounded border border-rule object-contain p-0.5"
                  />
                  {item.nameZh || item.nameEn || "未命名项目"}
                </h2>
                {item.nameZh && item.nameEn && (
                  <p className="mt-1 text-xs text-ink-tertiary">
                    {item.nameEn}
                  </p>
                )}
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-secondary">
                  {item.description}
                </p>
                {item.projectUrl && validUrl(item.projectUrl, true) && (
                  <a
                    href={item.projectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 block truncate font-mono text-xs text-ink-secondary hover:text-accent"
                  >
                    ↗ {item.projectUrl}
                  </a>
                )}
              </div>
              <div className="flex flex-col gap-x-3 md:flex-row">
                <button
                  className={styles.action}
                  onClick={() => setDialog({ type: "edit", item })}
                >
                  编辑
                </button>
                <button
                  className={styles.action}
                  onClick={() => setDialog({ type: "delete", item })}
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
          aria-label="项目分页"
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
      {dialog && (
        <ProjectDialog
          action={dialog}
          onClose={(message) => {
            setDialog(undefined);
            if (!message) return;
            if (dialog.type === "create") {
              setPage(1);
              setSearch("");
            }
            refresh(message);
          }}
        />
      )}
    </AdminShell>
  );
}
