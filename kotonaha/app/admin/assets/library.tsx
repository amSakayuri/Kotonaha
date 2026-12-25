import { useState, useRef, useEffect } from "react";
import { AdminError } from "../api";
import styles from "../admin.module.css";
import {
  formats,
  limit,
  listAssets,
  upload,
  uploadIssue,
  errorText,
  type Picture,
} from "./api";
import { PictureDialog, Thumbnail, sizeLabel } from "./picture-dialog";

export function Library({ onPick }: { onPick?: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<"assets" | "refs">("assets");
  const [scan, setScan] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<{ items: Picture[]; total: number }>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [picture, setPicture] = useState<Picture>();
  const [progress, setProgress] = useState("");
  const [over, setOver] = useState(false);
  const library = source === "assets";
  const picking = !!onPick;
  const query = search.trim();
  const serverPage = library ? page : 1;
  const serverQuery = library ? query : "";
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      if (library) {
        const result = await listAssets(serverPage, serverQuery, signal);
        if (signal.aborted) return;
        const last = Math.max(1, Math.ceil(result.total / limit));
        if (serverPage > last) {
          setPage(last);
          return;
        }
        setData(result);
      } else {
        const { references } = await import("./references");
        if (signal.aborted) return;
        const items = await references(signal, scan);
        if (!signal.aborted) setData({ items, total: items.length });
      }
    }
    const timer = setTimeout(
      () =>
        load().catch((e) => {
          if (signal.aborted) return;
          if (!picking && e instanceof AdminError && e.status === 401) {
            window.location.replace("/admin/login?next=%2Fadmin%2Fassets");
            return;
          }
          setError(errorText(e));
        }),
      serverQuery ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [library, serverPage, serverQuery, revision, scan, picking]);

  function reset() {
    setData(undefined);
    setError("");
    setNotice("");
  }
  function refresh() {
    reset();
    if (!library) setPage(1);
    setRevision((v) => v + 1);
  }
  function switchTo(next: typeof source) {
    reset();
    setSearch("");
    setPage(1);
    setScan(false);
    setSource(next);
    setRevision((v) => v + 1);
  }

  async function send(files: File[]) {
    if (progress || !files.length || !library || !data) return;
    let completed = 0;
    const failures: string[] = [];
    setNotice("");
    for (const [index, file] of files.entries()) {
      const issue = uploadIssue(file);
      if (issue) {
        failures.push(file.name + " " + issue);
        continue;
      }
      setProgress("正在上传 " + (index + 1) + " / " + files.length);
      try {
        await upload(file);
        completed++;
      } catch (e) {
        failures.push(file.name + " " + errorText(e));
      }
    }
    setProgress("");
    if (completed) {
      setPage(1);
      setSearch("");
      refresh();
    }
    setNotice("已上传 " + completed + " 张图片。" + failures.join("；"));
  }
  useEffect(() => {
    if (!library || !data || picture || progress) return;
    function paste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        void send(files);
      }
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  });
  const matches = library
    ? []
    : (data?.items.filter(
        (item) =>
          "sources" in item &&
          [item.name, item.url, ...item.sources].some((value) =>
            value.toLowerCase().includes(query.toLowerCase()),
          ),
      ) ?? []);
  const total = library ? (data?.total ?? 0) : matches.length;
  const items = library
    ? (data?.items ?? [])
    : matches.slice((page - 1) * limit, page * limit);
  const pages = Math.ceil(total / limit);
  const Title = onPick ? "h2" : "h1";
  return (
    <>
      <header className={styles.header}>
        <Title>{onPick ? "插入图片" : "资源管理"}</Title>
        <div className="flex items-center gap-4">
          <button
            type="button"
            className={styles.action}
            disabled={!!progress || (!data && !error)}
            onClick={refresh}
          >
            刷新
          </button>
          {library && (
            <button
              type="button"
              className={styles.primary}
              disabled={!data || !!progress}
              onClick={() => input.current?.click()}
            >
              上传图片 <span aria-hidden>＋</span>
            </button>
          )}
        </div>
      </header>
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3">
        <div className="flex gap-5">
          <button
            type="button"
            className={styles.tab}
            aria-pressed={library}
            disabled={!!progress}
            onClick={() => switchTo("assets")}
          >
            资源库
          </button>
          <button
            type="button"
            className={styles.tab}
            aria-pressed={!library}
            disabled={!!progress}
            onClick={() => switchTo("refs")}
          >
            站点引用
          </button>
        </div>
        <input
          aria-label="搜索图片"
          maxLength={library ? 255 : undefined}
          className={styles.input + " w-full sm:w-60"}
          type="search"
          disabled={!!progress}
          placeholder={library ? "搜索文件名" : "搜索名称、地址或来源"}
          value={search}
          onChange={(e) => {
            if (library && (query !== e.target.value.trim() || page !== 1))
              reset();
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {library ? (
        <div className="mt-5">
          <input
            type="file"
            className="hidden"
            multiple
            accept={formats.join(",")}
            ref={input}
            onChange={(e) => {
              void send(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={!data || !!progress}
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              void send(Array.from(e.dataTransfer.files));
            }}
            className={
              "block w-full cursor-pointer rounded border border-dashed px-4 py-6 text-center text-sm disabled:cursor-default " +
              (over
                ? "border-accent bg-paper-sunken"
                : "border-rule hover:border-ink-secondary")
            }
          >
            <span className="block">
              {progress || "拖入、粘贴或点击选择图片"}
            </span>
            <span className="mt-2 block font-mono text-xs text-ink-tertiary">
              PNG · JPEG · GIF · WebP · AVIF · 单张不超过 10 MB
            </span>
          </button>
        </div>
      ) : (
        <div className="mt-4 text-sm leading-6 text-ink-secondary">
          <p>
            从站点设置、项目和友链中提取图片，按地址合并。
            {scan ? "已选择扫描中英文文章及草稿。" : ""}
          </p>
          <label className="mt-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={scan}
              onChange={(e) => {
                reset();
                setPage(1);
                setScan(e.target.checked);
              }}
            />
            同时扫描文章和草稿
          </label>
        </div>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm wrap-anywhere text-accent">
          {notice}
        </p>
      )}
      {error ? (
        <div role="alert" className="py-12 text-center text-sm">
          {error}{" "}
          <button type="button" className={styles.action} onClick={refresh}>
            重试
          </button>
        </div>
      ) : !data ? (
        <p className="py-12 text-center text-sm" role="status">
          {scan ? "正在扫描文章…" : "正在读取图片…"}
        </p>
      ) : !items.length ? (
        <p className="py-14 text-center text-sm text-ink-secondary">
          {query
            ? "没有匹配的图片。"
            : library
              ? "暂未上传图片"
              : "暂无图片引用"}
        </p>
      ) : (
        <>
          <p className="mt-6 mb-3 text-sm text-ink-secondary">
            共 {total} 张图片
          </p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-4">
            {items.map((image) => (
              <li
                key={"id" in image ? image.id : image.url}
                className="min-w-0"
              >
                <button
                  type="button"
                  disabled={!!progress}
                  onClick={() => setPicture(image)}
                  className="group block w-full cursor-pointer text-left"
                  aria-haspopup="dialog"
                >
                  <span className="flex aspect-[4/3] overflow-hidden rounded border border-rule bg-paper-sunken group-hover:border-ink-secondary">
                    <Thumbnail image={image} />
                  </span>
                  <span
                    className="mt-2 block truncate text-sm font-medium group-hover:text-accent"
                    title={image.name}
                  >
                    {image.name}
                  </span>
                  <span className="mt-1 block truncate text-xs text-ink-tertiary">
                    {"id" in image
                      ? sizeLabel(image.size) +
                        " · " +
                        image.usageCount +
                        " 处引用"
                      : image.sources.join("、")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav
              aria-label="资源分页"
              className="mt-6 flex items-center justify-end gap-4 text-sm"
            >
              <button
                type="button"
                className={styles.action}
                disabled={page <= 1 || !!progress}
                onClick={() => {
                  if (library) reset();
                  setPage(page - 1);
                }}
              >
                上一页
              </button>
              {page} / {pages}
              <button
                type="button"
                className={styles.action}
                disabled={page >= pages || !!progress}
                onClick={() => {
                  if (library) reset();
                  setPage(page + 1);
                }}
              >
                下一页
              </button>
            </nav>
          )}
        </>
      )}
      {picture && (
        <PictureDialog
          image={picture}
          onPick={onPick}
          onDeleted={() => {
            setPicture(undefined);
            refresh();
            setNotice("图片已删除。");
          }}
          onClose={() => setPicture(undefined)}
        />
      )}
    </>
  );
}
