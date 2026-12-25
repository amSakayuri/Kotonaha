import { useRef, useEffect, type ReactNode } from "react";
import type { Draft, Fields } from "./article-form";
import { kinds, languages } from "./api";
import { Markdown } from "@/components/markdown";
import type { ContentLang } from "@/lib/i18n";
import type { Snapshot } from "./local-draft";
import styles from "../admin.module.css";
import { prose } from "../writing-area";

export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close?: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      style={{ width: wide ? "min(49rem, calc(100% - 24px))" : undefined }}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close?.();
      }}
    >
      <div className={styles.header}>
        <h2>{title}</h2>
        {close && (
          <button className={styles.action} onClick={close}>
            关闭
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}

function Summary({ item }: { item: Snapshot }) {
  const d = item[item.language] ?? item.zh ?? item.en;
  return (
    <div className="my-3 min-w-0 text-sm wrap-anywhere">
      <p className="text-xs text-ink-tertiary">
        {new Date(item.at).toLocaleString("zh-CN")} ·{" "}
        {[item.zh && "中文", item.en && "英文", item.fields && "文章信息"]
          .filter(Boolean)
          .join(" / ")}
      </p>
      <p className="mt-2 line-clamp-1 font-medium">
        {d?.title || (item.fields && kinds[item.fields.type]) || "无标题"}
      </p>
      <p className="mt-1 line-clamp-2 text-ink-secondary">
        {d?.markdown || item.fields?.tags.join(" · ")}
      </p>
    </div>
  );
}

export function Recovery({
  item,
  restore,
  discard,
}: {
  item: Snapshot;
  restore: () => void;
  discard: () => void;
}) {
  return (
    <Modal title="发现未提交的本机草稿">
      <Summary item={item} />
      <p className="text-sm leading-6 text-ink-secondary">
        恢复会将本机修改放回编辑区。保存前，线上内容保持不变。
      </p>
      <div className="mt-5 flex justify-end gap-4">
        <button
          className={styles.action}
          onClick={() => {
            if (window.confirm("确定丢弃这份本机草稿吗？")) discard();
          }}
        >
          丢弃草稿
        </button>
        <button className={styles.primary} onClick={restore}>
          恢复草稿
        </button>
      </div>
    </Modal>
  );
}

export function History({
  items,
  restore,
  close,
  clear,
}: {
  items: Snapshot[];
  restore: (item: Snapshot) => void;
  close: () => void;
  clear: () => void;
}) {
  return (
    <Modal title="本机版本" close={close}>
      <p className="my-3 text-sm leading-6 text-ink-secondary">
        仅存于此浏览器，最多保留最近 5 份。恢复后请检查内容，再手动保存。
      </p>
      {items.length === 0 ? (
        <p className="py-5 text-center text-sm">暂无版本</p>
      ) : (
        <>
          {items.map((item, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 border-t border-rule"
            >
              <Summary item={item} />
              <button
                className={styles.secondary}
                onClick={() => {
                  if (
                    window.confirm(
                      "将此版本载入编辑区？当前输入会先备份为本机版本。",
                    )
                  )
                    restore(item);
                }}
              >
                恢复
              </button>
            </div>
          ))}
          <button
            className={styles.action}
            onClick={() => {
              if (window.confirm("清空这篇文章的本机历史版本？")) clear();
            }}
          >
            清空历史
          </button>
        </>
      )}
    </Modal>
  );
}

export function ReadingPreview({
  draft,
  language,
  fields,
  date,
  close,
}: {
  draft: Draft;
  language: ContentLang;
  fields: Fields;
  date?: string;
  close: () => void;
}) {
  const lang = language === "zh" ? "zh-CN" : "en";
  const font =
    fields.type === "short" || fields.type === "discussion"
      ? "font-short"
      : "font-prose";
  return (
    <Modal title="阅读预览" close={close} wide>
      <article
        lang={lang}
        className="mx-auto my-8 max-w-[38rem] wrap-anywhere"
        onClickCapture={(e) => {
          if ((e.target as HTMLElement).closest("a")) e.preventDefault();
        }}
      >
        <header className="border-b border-rule pb-8">
          <h1
            className={
              font +
              " text-[32px] leading-[1.35] font-bold tracking-[-0.01em] text-ink sm:text-[40px]"
            }
          >
            {draft.title.trim() ||
              (fields.type === "short" ? kinds.short : "未命名文章")}
          </h1>
          <p className="mt-5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs tracking-[0.04em] text-ink-tertiary">
            <span>
              {date
                ? new Date(date).toLocaleDateString("sv-SE", {
                    timeZone: "Asia/Shanghai",
                  })
                : fields.date.slice(0, 10)}
            </span>
            <span>
              {kinds[fields.type]} · {languages[language]}
            </span>
            {fields.type === "novel" && (
              <span>
                第 {fields.volume} 卷 · 第 {fields.chapter} 章
              </span>
            )}
            {fields.tags.map((t) => (
              <span key={t}>#{t}</span>
            ))}
          </p>
        </header>
        <Markdown
          source={draft.markdown}
          className={"prose mt-10 max-w-[38em] " + prose[fields.type]}
          lang={lang}
        />
      </article>
    </Modal>
  );
}
