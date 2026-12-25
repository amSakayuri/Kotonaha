import { useEffect, useId, useRef, useState } from "react";
import { type ContentLang } from "@/lib/i18n";
import {
  AdminError,
  articleLabel,
  errorMessage,
  languages,
  request,
  write,
  type Article,
  type Entry,
} from "./api";
import styles from "../admin.module.css";

type Props = {
  entry: Entry;
  onClose: () => void;
} & (
  | { action: "delete"; onDeleted: () => void }
  | {
      action: "unpublish";
      language?: ContentLang;
      unsaved?: boolean;
      onUnpublished: (article: Article, message: string) => void;
    }
);

export function ArticleActionDialog(props: Props) {
  const { entry, onClose } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const deleting = props.action === "delete";
  const [language, setLanguage] = useState<ContentLang | undefined>(
    deleting ? undefined : props.language,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const live = entry.translations.filter((t) => t.publishedAt);
  const scope = language ? languages[language] + "版" : "整篇文章";
  const title = language
    ? live.find((t) => t.language === language)?.title
    : undefined;
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError("");
    setExpired(false);
    const path = "articles/" + entry.id;
    try {
      if (props.action === "delete") {
        const result = await request<{ success: boolean }>(path, {
          method: "DELETE",
        });
        if (!result.success) throw new Error("Delete failed");
        props.onDeleted();
      } else {
        const suffix = language ? "/translations/" + language : "";
        const updated = await write<Article>(
          path + suffix + "/unpublish",
          "POST",
        );
        props.onUnpublished(updated, scope + "已撤回");
      }
      onClose();
    } catch (error) {
      setBusy(false);
      setExpired(error instanceof AdminError && error.status === 401);
      setError(
        error instanceof AdminError && error.status === 404
          ? "文章或语言版本已不存在，请刷新列表。"
          : errorMessage(error),
      );
    }
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id={titleId}>{deleting ? "移入回收站？" : "撤回" + scope + "？"}</h2>
      <p className="mt-4 font-medium wrap-anywhere">
        {title || articleLabel(entry)}
      </p>
      {!deleting &&
        !props.language &&
        (live.length > 1 || entry.translations.some((t) => t.scheduledAt)) && (
          <fieldset
            disabled={busy}
            className="mt-3 flex flex-wrap gap-x-5 text-sm"
          >
            <legend className="sr-only">撤回范围</legend>
            {[undefined, ...live.map((t) => t.language)].map((lang) => (
              <label
                key={lang ?? "all"}
                className="flex min-h-10 cursor-pointer items-center gap-2"
              >
                <input
                  type="radio"
                  name={titleId}
                  checked={lang === language}
                  className="accent-accent"
                  onChange={() => setLanguage(lang)}
                />
                {lang ? "仅" + languages[lang] + "版" : "整篇文章"}
              </label>
            ))}
          </fieldset>
        )}
      <div className="my-5 grid gap-2 text-sm leading-6 text-ink-secondary">
        {deleting ? (
          <>
            <p>
              所有语言版本将从前台移除，定时发布和待发送通知将取消。可在回收站恢复为草稿，阅读量和历史版本会保留。
            </p>
            {entry.position && <p>所属小说和其他章节会保留。</p>}
          </>
        ) : (
          <>
            <p>
              {language && live.length > 1
                ? scope + "将转为草稿，另一语言版本仍然公开。"
                : "撤回后文章将转为草稿，读者将无法访问。"}
              正文、标签和阅读量会保留，重新发布不会重复发送订阅邮件。
            </p>
            {entry.translations.some((t) => t.scheduledAt) && (
              <p className="text-accent">
                {language
                  ? "另一语言版本将按原计划定时发布。"
                  : "撤回整篇文章也会取消其他语言版本的定时发布。"}
              </p>
            )}
            {props.unsaved && <p>未保存的更改会保留在编辑器中。</p>}
          </>
        )}
        {error && (
          <p role="alert" className="text-accent">
            {error}
          </p>
        )}
        {expired && (
          <a
            href="/admin/login"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            在新标签页登录 ↗
          </a>
        )}
      </div>
      <div className="flex justify-end gap-5">
        <button
          type="button"
          className={styles.action}
          disabled={busy}
          onClick={onClose}
        >
          取消
        </button>
        <button
          type="button"
          className={
            deleting
              ? styles.primary + " " + styles.destructive
              : styles.primary
          }
          disabled={busy}
          onClick={confirm}
        >
          {deleting
            ? busy
              ? "正在移入…"
              : "移入回收站"
            : busy
              ? "正在撤回…"
              : "确认撤回"}
        </button>
      </div>
    </dialog>
  );
}
