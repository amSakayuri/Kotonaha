import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { request } from "../api";
import { readMail } from "../settings/mail-form";
import { categories } from "../subscriptions/api";
import {
  articleLabel,
  languages,
  readAll,
  type Article,
  type Entry,
} from "../posts/api";
import styles from "../admin.module.css";
import { message, redirectExpired, test, type Category } from "./api";

export function MailTools({ blogName }: { blogName: string }) {
  const [smtp, setSmtp] = useState<Awaited<ReturnType<typeof readMail>>>();
  const [loadingError, setLoadingError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState<"send" | "preview">();
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    readMail(signal)
      .then((result) => {
        if (!signal.aborted) setSmtp(result);
      })
      .catch((e) => {
        if (!signal.aborted && !redirectExpired(e))
          setLoadingError("无法读取 SMTP 配置。");
      });
    return () => controller.abort();
  }, [attempt]);
  async function run(email?: string) {
    if (testing) return;
    setTesting(true);
    setError("");
    setFeedback("");
    try {
      await test(email);
      setFeedback(
        email
          ? "测试邮件已提交给邮件服务器，请检查收件箱。"
          : "SMTP 连接及认证成功，未发送邮件。",
      );
      setDialog(undefined);
    } catch (e) {
      if (!redirectExpired(e)) setError(message(e));
    } finally {
      setTesting(false);
    }
  }
  return (
    <section className="mt-7 border-y border-rule py-5">
      <div className={styles.toolbar}>
        <div className="min-w-0">
          <h2 className="font-medium">发信服务</h2>
          <p className="mt-1 text-sm wrap-anywhere text-ink-secondary">
            {loadingError ||
              (smtp?.configured
                ? smtp.fromAddress + " · " + smtp.host
                : smtp
                  ? "尚未配置 SMTP"
                  : "正在读取 SMTP 配置…")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4">
          {loadingError && (
            <button
              className={styles.action}
              onClick={() => {
                setLoadingError("");
                setAttempt((v) => v + 1);
              }}
            >
              重试
            </button>
          )}
          <Link href="/admin/settings#mail" className={styles.action}>
            邮件设置
          </Link>
          <button
            className={styles.action}
            disabled={!smtp?.configured || testing}
            onClick={() => run()}
          >
            测试连接
          </button>
          <button
            className={styles.action}
            disabled={testing}
            onClick={() => setDialog("preview")}
          >
            模板预览
          </button>
          <button
            className={styles.secondary}
            disabled={!smtp?.configured || testing}
            onClick={() => {
              setError("");
              setFeedback("");
              setDialog("send");
            }}
          >
            发送测试邮件
          </button>
        </div>
      </div>
      {feedback && (
        <p className="mt-3 text-sm text-ink-secondary" role="status">
          {feedback}
        </p>
      )}
      {error && !dialog && (
        <p className="mt-3 text-sm text-accent" role="alert">
          {error}
        </p>
      )}
      {dialog && (
        <MailDialog
          mode={dialog}
          blogName={blogName}
          busy={testing}
          error={error}
          send={run}
          close={() => {
            setDialog(undefined);
            setError("");
          }}
        />
      )}
    </section>
  );
}

function MailDialog({
  mode,
  blogName,
  send,
  close,
  busy,
  error,
}: {
  mode: "send" | "preview";
  blogName: string;
  send: (email: string) => void;
  close: () => void;
  busy: boolean;
  error: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      className={styles.dialog}
      ref={ref}
      aria-labelledby="mail-title"
      style={{ width: "min(40rem, calc(100% - 24px))" }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className={styles.header}>
        <h2 id="mail-title">
          {mode === "send" ? "发送测试邮件" : "邮件模板预览"}
        </h2>
        <button className={styles.action} disabled={busy} onClick={close}>
          关闭
        </button>
      </div>
      {mode === "preview" ? (
        <Preview blogName={blogName} />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const email = String(
              new FormData(e.currentTarget).get("email"),
            ).trim();
            if (email) send(email);
          }}
        >
          <label className={styles.field + " mt-6"}>
            收件邮箱
            <input
              className={styles.input}
              type="email"
              name="email"
              maxLength={254}
              required
              disabled={busy}
              placeholder="reader@example.com"
            />
          </label>
          <p className="mt-3 text-sm text-ink-secondary">
            使用已保存的 SMTP 配置向上方地址发送一封测试邮件，不会添加订阅。
          </p>
          {error && (
            <p className="mt-3 text-sm text-accent" role="alert">
              {error}
            </p>
          )}
          <div className="mt-6 flex justify-end">
            <button className={styles.primary} disabled={busy}>
              {busy ? "正在发送…" : "确认发送"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

function Preview({ blogName }: { blogName: string }) {
  const [confirm, setConfirm] = useState(false);
  const [category, setCategory] = useState<Category>("technical");
  const [entries, setEntries] = useState<Entry[]>();
  const [id, setId] = useState("");
  const [article, setArticle] = useState<Article>();
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    readAll<Entry>("articles", signal)
      .then((rows) => {
        if (!signal.aborted)
          setEntries(rows.filter((row) => row.translations.length));
      })
      .catch((e) => {
        if (!signal.aborted && !redirectExpired(e))
          setError("文章读取失败，当前展示模板占位符。");
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    request<Article>("articles/" + encodeURIComponent(id), { signal })
      .then((row) => {
        if (!signal.aborted) setArticle(row);
      })
      .catch((e) => {
        if (!signal.aborted && !redirectExpired(e))
          setError("无法读取文章内容。");
      });
    return () => controller.abort();
  }, [id]);
  const version = article?.translations[index];
  const title = version
    ? (version.title ?? (version.language === "zh" ? "即时" : "Short"))
    : "【文章标题】";
  const section =
    article?.type === "short" || article?.type === "discussion"
      ? "posts"
      : "works";
  const link =
    version && article
      ? window.location.origin +
        "/" +
        section +
        "/" +
        article.id +
        "?lang=" +
        version.language
      : "【文章链接】";
  const subject =
    (confirm ? "Confirm your " + category + " subscription" : title) +
    " · " +
    blogName;
  const content = confirm
    ? "Confirm your subscription within 24 hours:\n【确认链接】"
    : title +
      "\n\n" +
      link +
      "\n\n" +
      (version?.markdown.slice(0, 500) ?? "【正文前 500 个字符】") +
      "\n\nUnsubscribe: 【退订链接】";
  return (
    <>
      <div className="my-4 flex gap-5">
        {["新文章通知", "订阅确认"].map((name, i) => (
          <button
            key={name}
            className={styles.tab}
            aria-pressed={confirm === !!i}
            onClick={() => setConfirm(!!i)}
          >
            {name}
          </button>
        ))}
      </div>
      {confirm ? (
        <select
          className={styles.input}
          aria-label="订阅类别"
          value={category}
          onChange={(e) => setCategory(e.target.value as Category)}
        >
          {Object.entries(categories).map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
        </select>
      ) : (
        <>
          <div className="flex gap-4">
            <select
              aria-label="预览文章"
              className={styles.input + " min-w-0 flex-1"}
              value={id}
              onChange={(e) => {
                setArticle(undefined);
                setId(e.target.value);
                setIndex(0);
                setError("");
              }}
            >
              <option value="">选择文章预览正文</option>
              {entries?.map((row) => (
                <option value={row.id} key={row.id}>
                  {articleLabel(row)}
                </option>
              ))}
            </select>
            {article && (
              <select
                aria-label="预览语言"
                className={styles.input}
                value={index}
                onChange={(e) => setIndex(Number(e.target.value))}
              >
                {article.translations.map((v, i) => (
                  <option key={v.language} value={i}>
                    {languages[v.language]}
                  </option>
                ))}
              </select>
            )}
          </div>
          {error && (
            <p className="mt-2 text-sm text-accent" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      <div className="my-5 border-y border-rule py-5 wrap-anywhere">
        <p className="font-semibold">{subject}</p>
        <pre className="mt-4 text-sm leading-6 whitespace-pre-wrap text-ink-secondary">
          {content}
        </pre>
      </div>
      <p className="text-xs leading-6 text-ink-secondary">
        仅预览，不会发送。文章链接按当前域名展示，确认和退订链接在投递时生成。
      </p>
    </>
  );
}
