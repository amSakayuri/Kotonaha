import { useEffect, useState } from "react";
import {
  AdminError,
  errorMessage,
  languages,
  request,
  write,
  type Article,
} from "./api";
import { Modal } from "./editor-dialogs";
import styles from "../admin.module.css";

type Version = { id: string; createdAt: string };
function stamp(value: string) {
  return new Date(value).toLocaleString("sv-SE", {
    timeZone: "Asia/Shanghai",
  });
}
export function CloudHistory({
  article,
  dirty,
  close,
  restore,
}: {
  article: Article;
  dirty: boolean;
  close: () => void;
  restore: (saved: Article) => void;
}) {
  const path = "articles/" + article.id + "/versions";
  const [items, setItems] = useState<Version[]>();
  const [selected, setSelected] = useState<{ row: Version; data: Article }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const published = article.translations.some((t) => t.publishedAt);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    request<{ items: Version[] }>(path, { signal })
      .then((result) => {
        if (!signal.aborted) setItems(result.items);
      })
      .catch((e) => {
        if (!signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, [path, revision]);
  function reload() {
    setItems(undefined);
    setSelected(undefined);
    setError("");
    setRevision((v) => v + 1);
  }
  async function action(type: "create" | "read" | "restore", row?: Version) {
    if (busy) return;
    if (
      type === "restore" &&
      !window.confirm(
        "用此版本替换整篇文章及所有语言内容？当前内容将先存为云端快照，所有定时发布将取消。",
      )
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (type === "create") {
        await write<Version>(path, "POST");
        reload();
        setNotice("已创建云端快照。");
      } else if (row) {
        const endpoint = path + "/" + row.id;
        if (type === "read")
          setSelected({ row, data: await request<Article>(endpoint) });
        else restore(await write<Article>(endpoint + "/restore", "POST"));
      }
    } catch (e) {
      setError(
        e instanceof AdminError && e.status === 409
          ? "请先撤回所有已发布版本，并确认章节位置可用。"
          : e instanceof AdminError && e.status === 404
            ? "文章或快照已不存在，请刷新。"
            : errorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal wide title="云端版本" close={busy ? undefined : close}>
      <p className="mt-3 text-sm leading-6 text-ink-secondary">
        服务器保留最近 5
        份快照，时间为北京时间。恢复将替换所有语言的正文、标题、标签、日期及章节位置。
      </p>
      {dirty && (
        <p className="mt-3 text-sm text-accent">
          请先保存所有修改，再创建快照或恢复版本。
        </p>
      )}
      {published && (
        <p className="mt-3 text-sm text-accent">
          恢复前请先撤回所有已发布的语言版本。
        </p>
      )}
      <div className="my-4 flex flex-wrap items-center justify-between gap-3">
        {selected ? (
          <button
            className={styles.action}
            disabled={busy}
            onClick={() => {
              setSelected(undefined);
              setError("");
            }}
          >
            ← 返回版本列表
          </button>
        ) : (
          <button className={styles.action} disabled={busy} onClick={reload}>
            刷新
          </button>
        )}
        {selected ? (
          <button
            className={styles.primary}
            disabled={busy || dirty || published}
            onClick={() => action("restore", selected.row)}
          >
            恢复此版本
          </button>
        ) : (
          <button
            className={styles.primary}
            disabled={busy || dirty || !items}
            onClick={() => action("create")}
          >
            创建云端快照
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-accent">
          {notice}
        </p>
      )}
      {selected ? (
        <div className="text-sm leading-7 wrap-anywhere">
          <p className="border-t border-rule pt-4">
            快照时间 {stamp(selected.row.createdAt)}
          </p>
          <p>
            文章日期 {stamp(selected.data.date).slice(0, 10)}{" "}
            {selected.data.tags.map((tag) => "#" + tag).join(" ")}
          </p>
          {selected.data.position && (
            <p>
              第 {selected.data.position.volume} 卷 · 第{" "}
              {selected.data.position.chapter} 章
            </p>
          )}
          {!selected.data.translations.length && <p>此版本无正文。</p>}
          {selected.data.translations.map((t) => (
            <section
              className="mt-4 border-t border-rule pt-4"
              key={t.language}
            >
              <h3 className="font-semibold">
                {languages[t.language]} · {t.title || "无标题"}
              </h3>
              <pre className="mt-2 whitespace-pre-wrap text-ink-secondary">
                {t.markdown}
              </pre>
            </section>
          ))}
        </div>
      ) : (
        <ul>
          {items?.map((row, index) => (
            <li
              className="flex flex-wrap items-center justify-between gap-2 border-t border-rule py-3"
              key={row.id}
            >
              <time className="font-mono text-sm" dateTime={row.createdAt}>
                {stamp(row.createdAt)}
                {index === 0 ? " · 最新" : ""}
              </time>
              <button
                disabled={busy}
                className={styles.action}
                onClick={() => action("read", row)}
              >
                查看版本
              </button>
            </li>
          ))}
        </ul>
      )}
      {!items && !error && <p role="status">正在读取版本…</p>}
      {items?.length === 0 && (
        <p className="py-6 text-center text-sm">暂无云端快照</p>
      )}
    </Modal>
  );
}
