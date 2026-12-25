import { useEffect, useState } from "react";
import type { NumberedPage } from "@/lib/api/public";
import {
  AdminError,
  articleLabel,
  beijingTime,
  errorMessage,
  kinds,
  languages,
  request,
  write,
  type Entry,
  type Article,
} from "./api";
import styles from "../admin.module.css";

type Removed = Entry & { deletedAt: string };
export function Trash({ back }: { back: () => void }) {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<NumberedPage<Removed>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    request<NumberedPage<Removed>>(
      "articles/trash?page=" + page + "&limit=12",
      { signal },
    )
      .then((result) => {
        if (signal.aborted) return;
        const last = Math.max(1, Math.ceil(result.total / result.limit));
        if (page > last) setPage(last);
        else setData(result);
      })
      .catch((e) => {
        if (!signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, [page, revision]);
  function load(next: number, notice = "") {
    setPage(next);
    setData(undefined);
    setError("");
    setMessage(notice);
    setRevision((v) => v + 1);
  }
  async function act(item: Removed, remove: boolean) {
    if (busy) return;
    const label = articleLabel(item);
    if (
      remove &&
      !window.confirm(
        "永久删除「" +
          label +
          "」的所有语言版本、历史版本和阅读记录？此操作无法撤销。",
      )
    )
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (remove) {
        const result = await request<{ success: boolean }>(
          "articles/trash/" + item.id,
          { method: "DELETE" },
        );
        if (!result.success) throw new Error();
      } else await write<Article>("articles/" + item.id + "/restore", "POST");
      load(
        page,
        "「" + label + "」" + (remove ? "已永久删除。" : "已恢复为草稿。"),
      );
    } catch (e) {
      setError(
        e instanceof AdminError && e.status === 404
          ? "该文章已移出回收站，请刷新。"
          : errorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className={styles.header}>
        <h1>回收站</h1>
        <button className={styles.action} disabled={busy} onClick={back}>
          ← 返回文章列表
        </button>
      </header>
      <p className="mt-6 border-b border-rule pb-4 text-sm leading-6 text-ink-secondary">
        恢复后所有语言版本均为草稿，保留阅读量和历史版本。定时发布需重新设置。
      </p>
      {message && (
        <p role="status" className="mt-4 text-sm wrap-anywhere text-accent">
          {message}
        </p>
      )}
      {error && (
        <div role="alert" className="mt-5 text-sm text-accent">
          {error}{" "}
          <button className={styles.action} onClick={() => load(page)}>
            刷新
          </button>
        </div>
      )}
      {!data && !error && (
        <p className="py-16 text-center text-sm">正在读取回收站…</p>
      )}
      {data && (
        <>
          {!data.total && (
            <p className="py-16 text-center text-ink-secondary">回收站为空</p>
          )}
          <ul>
            {data.items.map((item) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-5"
                key={item.id}
              >
                <div className="min-w-0 flex-1 basis-56">
                  <h2 className="font-medium wrap-anywhere">
                    {articleLabel(item)}
                  </h2>
                  <p className="mt-2 text-xs leading-6 text-ink-secondary">
                    {[
                      kinds[item.type],
                      ...item.translations.map((t) => languages[t.language]),
                      beijingTime(item.deletedAt) + " 移入（北京时间）",
                    ].join(" · ")}
                  </p>
                </div>
                <div className="flex gap-5">
                  <button
                    className={styles.action}
                    disabled={busy}
                    onClick={() => act(item, false)}
                  >
                    恢复为草稿
                  </button>
                  <button
                    className={styles.action}
                    disabled={busy}
                    onClick={() => act(item, true)}
                  >
                    永久删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {data.total > data.limit && (
            <nav
              aria-label="回收站分页"
              className="mt-5 flex items-center justify-end gap-4 text-sm"
            >
              <button
                className={styles.action}
                disabled={busy || page === 1}
                onClick={() => load(page - 1)}
              >
                上一页
              </button>
              {page} / {Math.ceil(data.total / data.limit)}
              <button
                className={styles.action}
                disabled={busy || page * data.limit >= data.total}
                onClick={() => load(page + 1)}
              >
                下一页
              </button>
            </nav>
          )}
        </>
      )}
    </>
  );
}
