import { useLayoutEffect, useState } from "react";
import Link from "next/link";
import { articleHref } from "@/lib/routes";
import { formatDate } from "@/lib/format";
import {
  articleLabel,
  beijingTime,
  kinds,
  languages,
  type Entry,
  type Novel,
} from "./api";
import { Trash } from "./trash";
import { ArticleActionDialog } from "./article-action-dialog";
import styles from "../admin.module.css";

const pageSize = 12;
const states = ["全部", "草稿", "定时", "已发布"] as const;
type Action = { entry: Entry; action: "delete" | "unpublish" };

function hasDraft(entry: Entry) {
  return (
    !entry.translations.length ||
    entry.translations.some((item) => !item.publishedAt && !item.scheduledAt)
  );
}

export function ArticleList({
  entries,
  novels,
  onChange,
  refresh,
}: {
  entries: Entry[];
  novels: Novel[];
  onChange: (id: string, updated: Entry | null) => void;
  refresh: () => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState<(typeof states)[number]>("全部");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<Action>();
  const [notice, setNotice] = useState("");
  const [trash, setTrash] = useState(false);
  useLayoutEffect(
    () => () => {
      setPending(undefined);
      setNotice("");
    },
    [],
  );
  function closeDialog() {
    setPending(undefined);
  }
  const books = new Map(novels.map((book) => [book.id, book.titleZh]));
  const keyword = query.trim().toLowerCase();
  const matching = entries.filter((entry) => {
    if (kind && entry.type !== kind) return false;
    if (!keyword) return true;
    return [
      ...entry.tags,
      ...entry.translations.map((item) => item.title),
      entry.position && books.get(entry.position.novelId),
      entry.id,
    ].some((value) => value?.toLowerCase().includes(keyword));
  });
  const groups = {
    全部: matching,
    草稿: matching.filter(hasDraft),
    定时: matching.filter((entry) =>
      entry.translations.some((t) => t.scheduledAt),
    ),
    已发布: matching.filter((entry) => entry.firstPublishedAt),
  };
  const items = groups[status];
  const pages = Math.ceil(items.length / pageSize);
  const current = Math.min(page, pages || 1);
  const start = (current - 1) * pageSize;
  if (trash)
    return (
      <Trash
        back={() => {
          setTrash(false);
          setNotice("");
          refresh();
        }}
      />
    );
  return (
    <>
      <header className={styles.header}>
        <h1>文章管理</h1>
        <p role="status" className="text-sm text-ink-secondary empty:hidden">
          {notice}
        </p>
        <div className="flex items-center gap-4">
          <button className={styles.action} onClick={() => setTrash(true)}>
            回收站
          </button>
          <Link className={styles.primary} href="/admin/posts/new">
            新建文章 <span aria-hidden>→</span>
          </Link>
        </div>
      </header>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-x-5 gap-y-4 border-b border-rule pb-4 sm:mt-10">
        <div
          className="flex flex-wrap gap-x-4 sm:gap-x-7"
          role="group"
          aria-label="发布状态"
        >
          {states.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              className={styles.tab}
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
            >
              {value}
              <span className="ml-2 font-mono text-xs">
                {groups[value].length}
              </span>
            </button>
          ))}
        </div>
        <div className="flex w-full items-center gap-4 sm:w-auto">
          <select
            aria-label="文章类型"
            className={styles.input}
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setPage(1);
            }}
          >
            <option value="">全部类型</option>
            {Object.entries(kinds).map(([type, name]) => (
              <option key={type} value={type}>
                {name}
              </option>
            ))}
          </select>
          <input
            className={styles.input + " min-w-0 flex-1 sm:w-56"}
            aria-label="搜索文章"
            placeholder="搜索标题、标签或小说名"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>
      {items.length ? (
        <table className={styles.list}>
          <caption className="sr-only">文章列表及中英文版本状态</caption>
          <thead>
            <tr>
              <th>标题</th>
              <th>类型</th>
              <th>语言与状态</th>
              <th>文章日期</th>
              <th className="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {items.slice(start, start + pageSize).map((entry) => (
              <ArticleRow
                key={entry.id}
                entry={entry}
                onAction={(action) => {
                  setNotice("");
                  setPending({ entry, action });
                }}
                book={
                  entry.position ? books.get(entry.position.novelId) : undefined
                }
              />
            ))}
          </tbody>
        </table>
      ) : (
        <div className="py-24 text-center text-ink-secondary">
          <p>{!entries.length ? "还没有文章。" : "没有符合条件的文章。"}</p>
          {!!entries.length && (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                setKind("");
                setStatus("全部");
                setQuery("");
                setPage(1);
              }}
            >
              清除筛选
            </button>
          )}
        </div>
      )}
      {pages > 1 && (
        <nav
          aria-label="文章分页"
          className="mt-5 flex items-center justify-end gap-5 text-sm"
        >
          <button
            className={styles.action}
            disabled={current <= 1}
            onClick={() => setPage(current - 1)}
          >
            上一页
          </button>
          <span className="font-mono text-xs">
            {current} / {pages}
          </span>
          <button
            className={styles.action}
            disabled={current >= pages}
            onClick={() => setPage(current + 1)}
          >
            下一页
          </button>
        </nav>
      )}
      {pending?.action === "delete" && (
        <ArticleActionDialog
          entry={pending.entry}
          action="delete"
          onClose={closeDialog}
          onDeleted={() => {
            onChange(pending.entry.id, null);
            setNotice("文章已移入回收站");
          }}
        />
      )}
      {pending?.action === "unpublish" && (
        <ArticleActionDialog
          entry={pending.entry}
          action="unpublish"
          onClose={closeDialog}
          onUnpublished={(article, message) => {
            onChange(article.id, article);
            setNotice(message);
          }}
        />
      )}
    </>
  );
}

function ArticleRow({
  entry,
  book,
  onAction,
}: {
  entry: Entry;
  book?: string;
  onAction: (action: Action["action"]) => void;
}) {
  const { id, type, translations, position } = entry;
  const live =
    translations.find((t) => t.language === "zh" && t.publishedAt) ??
    translations.find((t) => t.publishedAt);
  const url = "/admin/posts/" + id;
  const label = articleLabel(entry);
  return (
    <tr>
      <td>
        <Link
          className="block truncate text-[16px] font-medium hover:text-accent"
          title={label}
          href={url}
        >
          {label}
        </Link>
        {position && (
          <span className={styles.meta}>
            {book} · 第 {position.volume} 卷 第 {position.chapter} 章
          </span>
        )}
        {!!entry.tags.length && (
          <span className={styles.meta} title={entry.tags.join("、")}>
            {entry.tags.map((tag) => "#" + tag).join("　")}
          </span>
        )}
      </td>
      <td>{kinds[type]}</td>
      <td>
        {translations.length ? (
          translations.map((t) => (
            <span
              key={t.language}
              className={t.publishedAt ? "text-ink-secondary" : "text-accent"}
            >
              {languages[t.language]} ·{" "}
              {t.publishedAt ? "已发布" : t.scheduledAt ? "定时" : "草稿"}
              {t.scheduledAt && (
                <time
                  className="block text-xs"
                  title="北京时间"
                  dateTime={t.scheduledAt}
                >
                  {beijingTime(t.scheduledAt)}
                </time>
              )}
            </span>
          ))
        ) : (
          <span className="text-accent">草稿</span>
        )}
      </td>
      <td>
        <time className="font-mono text-xs" dateTime={entry.date}>
          {formatDate(entry.date)}
        </time>
      </td>
      <td>
        <div className="flex justify-end gap-1 sm:gap-2">
          {live && (
            <a
              className={styles.action}
              href={articleHref(entry, live.language)}
              target="_blank"
              rel="noreferrer"
            >
              查看<span aria-hidden> ↗</span>
            </a>
          )}
          <Link className={styles.action} href={url}>
            编辑
          </Link>
          {live && (
            <button
              type="button"
              className={styles.action}
              aria-haspopup="dialog"
              onClick={() => onAction("unpublish")}
            >
              撤回
            </button>
          )}
          <button
            type="button"
            className={styles.action}
            aria-haspopup="dialog"
            onClick={() => onAction("delete")}
          >
            删除
          </button>
        </div>
      </td>
    </tr>
  );
}
